"""What the tests share: the files of a tree, its playbooks, and how to render
its templates with the venv's Ansible. Files are found by content, not by path.
"""

import concurrent.futures
import glob
import json
import os
import re
import subprocess
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # until use_venv()
    yaml = None

FIXTURES = Path(__file__).with_name("fixtures.yml")
# Helpers that only say where shared files are: not settings of the lab.
PATH_HELPERS = ("common", "watch")
# What a lookup of the watch script looks like, written through its variable.
WATCH = "{{ lookup('template', 'watch.sh.j2') }}"
# The variables one run of Ansible renders.
PART = 25
INCLUDES = ("include_tasks", "import_tasks")
BLOCKS = ("block", "rescue", "always")


def tools():
    """The folder of deploy's tools: $LAB_TOOLS, else deploy_data/tools."""
    found = os.environ.get("LAB_TOOLS")
    return Path(found) if found else Path(__file__).resolve().parent.parent / "deploy_data" / "tools"


def venv():
    return tools() / "venv" / "bin"


def use_venv():
    """Run again with the venv's Python, which has Ansible's libraries."""
    python = venv() / "python"
    if not python.exists():
        sys.exit("No venv in %s: run ./deploy once, or set LAB_TOOLS." % tools())
    if Path(sys.prefix).resolve() != (tools() / "venv").resolve():
        os.execv(str(python), [str(python)] + sys.argv)


if yaml:
    class Loader(yaml.SafeLoader):
        pass

    for tag in ("!unsafe", "!vault"):
        Loader.add_constructor(tag, lambda loader, node: loader.construct_scalar(node))


def load(path):
    with open(path) as file:
        return yaml.load(file, Loader=Loader)


def module(key):
    return key.rsplit(".", 1)[-1]


class Tree:
    def __init__(self, root):
        self.root = Path(root).resolve()
        listed = subprocess.run(["git", "-C", str(self.root), "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                                capture_output=True)
        if listed.returncode == 0:
            names = listed.stdout.decode().split("\0")
        else:
            names = [str(path.relative_to(self.root)) for path in self.root.rglob("*") if path.is_file()]
        self.files = sorted(self.root / name for name in set(names) if name and (self.root / name).is_file())
        self.parsed = {}
        for path in self.files:
            if path.suffix in (".yml", ".yaml") and not self.is_template(path):
                try:
                    self.parsed[path] = load(path)
                except yaml.YAMLError:
                    self.parsed[path] = None
        self.playbooks = [path for path, data in self.parsed.items() if self.is_playbook(data)]
        self.vars_files = [path for path, data in self.parsed.items() if path.name == "vars.yml" and isinstance(data, dict)]
        # What "{{ watch }}" stands for, where a vars file defines it.
        self.watch = WATCH
        for path in self.vars_files:
            self.watch = self.parsed[path].get("watch", self.watch)
        configs = [path for path in self.files if path.name == "ansible.cfg"]
        self.ansible_cfg = configs[0] if configs else None

    def relative(self, path):
        return str(path.relative_to(self.root))

    def is_template(self, path):
        parts = path.relative_to(self.root).parts[:-1]
        if parts[:1] == ("tests",):
            return False
        return "templates" in parts or path.suffix == ".j2" or (parts[-1:] == ("monitoring",) and path.suffix == ".yml")

    def templates(self):
        return [path for path in self.files if self.is_template(path)]

    @staticmethod
    def is_playbook(data):
        return (isinstance(data, list) and bool(data) and
                all(isinstance(item, dict) and ("hosts" in item or any(module(k) == "import_playbook" for k in item))
                    for item in data))

    def play_vars_files(self, playbook, play):
        found = []
        for name in play.get("vars_files", []):
            path = Path(os.path.normpath(playbook.parent / self.helpers(name, playbook)))
            found.append(path)
        return found

    def helpers(self, text, playbook):
        """A path with the variables that say where shared files are."""
        text = re.sub(r"\{\{\s*common\s*\}\}", str(self.root / "common"), text)
        return re.sub(r"\{\{\s*playbook_dir\s*\}\}", str(playbook.parent), text)

    @staticmethod
    def fill(text, variables):
        """A text with the variables that are texts themselves, and their keys."""
        def value(match):
            found = variables.get(match[1])
            if match[2]:
                found = found.get(match[2]) if isinstance(found, dict) else None
            return found if isinstance(found, str) else match[0]
        previous = None
        while text != previous:
            previous, text = text, re.sub(r"\{\{\s*(\w+)(?:\.(\w+))?\s*\}\}", value, text)
        return text

    def resolve(self, reference, kind, task_file, playbook, variables=None):
        """The file Ansible finds for a reference in a task: kind is "templates",
        "files" or "tasks". Jinja in the reference matches anything. None if none."""
        reference = self.helpers(self.fill(reference, variables or {}), playbook)
        match = re.search(r"common\s*~\s*'/([^']+)'", reference)
        if match:
            reference = str(self.root / "common" / match[1])
        pattern = re.sub(r"\{\{.*?\}\}", "*", reference)
        if os.path.isabs(pattern):
            candidates = [os.path.normpath(pattern)]
        else:
            folders = [task_file.parent / kind, task_file.parent, playbook.parent / kind, playbook.parent]
            candidates = [str(folder / pattern) for folder in folders]
        for candidate in candidates:
            found = sorted(glob.glob(candidate.rstrip("/")))
            if found:
                prefix = candidate[:len(candidate) - len(pattern)]
                return Path(found[0]) if "*" not in pattern else Path(prefix + reference)
        return None

    def walk(self, tasks, task_file, playbook, inherited=None, seen=()):
        """Every task of a list, includes and blocks followed: (task, its file, its
        variables). An include with a literal loop is followed for each item."""
        for task in tasks or []:
            variables = dict(inherited or {}, **(task.get("vars") or {}))
            yield task, task_file, variables
            for key in BLOCKS:
                if key in task:
                    yield from self.walk(task[key], task_file, playbook, variables, seen)
            for key, value in task.items():
                if module(key) in INCLUDES:
                    name = value["file"] if isinstance(value, dict) else value
                    path = self.resolve(name, "tasks", task_file, playbook, variables)
                    items = [{}]
                    if isinstance(task.get("loop"), list):
                        items = [{task.get("loop_control", {}).get("loop_var", "item"): item} for item in task["loop"]]
                    for item in items if path and path not in seen else []:
                        yield from self.walk(load(path), path, playbook, dict(variables, **item), seen + (path,))

    def play_tasks(self, play, playbook):
        for key in ("pre_tasks", "tasks", "post_tasks", "handlers"):
            yield from self.walk(play.get(key), playbook, playbook)


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)


LOOKUP = re.compile(r"lookup\(\s*'(?:ansible\.builtin\.)?template'\s*,\s*(common\s*~\s*'[^']+'|'[^']+')")


def template_uses(tree):
    """Every time a playbook renders a template: with which play, variables and loop."""
    for playbook in sorted(tree.playbooks, key=lambda path: (path.name, str(path))):
        for index, play in enumerate(tree.parsed[playbook]):
            for task, task_file, variables in tree.play_tasks(play, playbook):
                use = {"playbook": playbook, "index": index, "play": play, "vars": variables,
                       "task": task.get("name", ""), "loop": task.get("loop"), "delimiters": {},
                       # A task that looks whether the file is there does without it.
                       "optional": "is exists" in str(task.get("when", ""))}
                sources = []
                for key, value in task.items():
                    if module(key) == "template" and isinstance(value, dict):
                        sources.append(value["src"])
                        use["delimiters"] = {name: value[name] for name in ("variable_start_string", "variable_end_string") if name in value}
                if sources:
                    for source in sources:
                        yield from expand(tree, use, source, task_file)
                    continue
                own = {key: value for key, value in task.items() if key not in BLOCKS}
                found = []
                for text in strings([own, variables]):
                    text = text.replace("{{ watch }}", tree.watch)
                    for match in LOOKUP.finditer(text):
                        reference = match[1] if match[1].startswith("common") else match[1][1:-1]
                        if reference not in found:
                            found.append(reference)
                # The loop, and the variables it names.
                looped = [use["loop"]] + [variables[word] for word in re.findall(r"\w+", str(use["loop"])) if word in variables]
                if any(LOOKUP.search(text) for text in strings(looped)):
                    use["loop"] = None
                for reference in found:
                    yield dict(use, source=reference, path=tree.resolve(reference, "templates", task_file, playbook, variables))


def expand(tree, use, source, task_file):
    """The templates a task renders: one for each item of a literal loop."""
    loop = use["loop"]
    if "item" in source and isinstance(loop, list):
        done = set()
        for item in loop:
            name = source
            if isinstance(item, str):
                name = re.sub(r"\{\{\s*item\s*\}\}", item, name)
            elif isinstance(item, dict):
                name = re.sub(r"\{\{\s*item\.(\w+)\s*\}\}", lambda m: str(item.get(m[1], m[0])), name)
            if name not in done:
                done.add(name)
                yield dict(use, source=name, loop=[item], path=tree.resolve(name, "templates", task_file, use["playbook"], use["vars"]))
    else:
        yield dict(use, source=source, path=tree.resolve(source, "templates", task_file, use["playbook"], use["vars"]))


# --- Rendering through Ansible -------------------------------------------------

def step_of(path):
    """The number and the subject of the step a file belongs to, or None."""
    found = re.search(r"/steps/(\d+)-([^/]+)/", str(path))
    return (int(found[1]), found[2]) if found else None


def fixtures(tree, work, step=None):
    """The extra variables of a rendering, and the files they name, made in work.
    With the number of a step: only what exists when this step runs."""
    data = load(FIXTURES)
    made_by, declared = data.pop("made_by"), {}
    for path in tree.root.glob("steps/*/step.yml"):
        declared[step_of(path)] = load(path)
    numbers = {subject: number for number, subject in declared}
    for (number, _), content in declared.items():
        for password in content.get("passwords") or []:
            if step is not None and number > step:
                data.pop(password["name"], None)
    for name, content in data.pop("files").items():
        if step is not None and name in made_by and numbers[made_by[name]] > step:
            continue
        path = work / "data" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content if isinstance(content, str) else json.dumps(content))
    text = json.dumps(data).replace("@DATA@", str(work / "data"))
    extra = json.loads(text)
    extra["common"] = str(tree.root / "common")
    return extra


def ansible(tree, work, arguments, stdout="default", **variables):
    env = dict(os.environ, ANSIBLE_HOME=str(work / "ansible-home"), ANSIBLE_STDOUT_CALLBACK=stdout,
               ANSIBLE_FORCE_COLOR="0", ANSIBLE_NOCOLOR="1", PYTHONWARNINGS="ignore",
               ANSIBLE_LOCAL_TEMP=str(work / "tmp"), ANSIBLE_REMOTE_TEMP=str(work / "tmp"))
    env.pop("LAB_EVENTS", None)
    if tree.ansible_cfg:
        env["ANSIBLE_CONFIG"] = str(tree.ansible_cfg)
    # Ansible only finds the filters beside the playbook by itself.
    filters = sorted({str(path.parent) for path in tree.files
                      if path.suffix == ".py" and ("filter_plugins" in path.parts or path.parent.name == "filter")})
    if filters:
        env["ANSIBLE_FILTER_PLUGINS"] = os.pathsep.join(filters)
    env.update(variables)
    return subprocess.run([str(venv() / "ansible-playbook")] + arguments, env=env, cwd=str(work),
                          capture_output=True, text=True)


def inventory(names):
    local = {"ansible_connection": "local", "ansible_python_interpreter": str(venv() / "python")}
    return {"all": {"hosts": {name: dict(local) for name in names}}}


def hosts_of(playbook, extra):
    """The hosts deploy runs a playbook on: every host, if the fixtures do not say."""
    known = extra["playbook_hosts"]
    everything = list(dict.fromkeys(name for names in known.values() for name in names))
    listed = known.get(playbook.name, everything) if playbook else everything
    return [extra["lab_host_address"] if name == "lab" else name for name in listed]


def run_plays(tree, folder, plays, extra, hosts):
    """Run plays, with their own files in folder: several can run at once."""
    work = Path(folder)
    work.mkdir(parents=True, exist_ok=True)
    (work / "plays.json").write_text(json.dumps(plays))
    (work / "inventory.json").write_text(json.dumps(inventory(hosts)))
    (work / "extra.json").write_text(json.dumps(extra))
    done = ansible(tree, work, ["-i", str(work / "inventory.json"), "-e", "@" + str(work / "extra.json"), str(work / "plays.json")])
    # 2: a task failed, which its output says. Anything else stops the plays.
    if done.returncode not in (0, 2):
        lines = [line for line in (done.stdout + done.stderr).splitlines() if re.search(r"ERROR|fatal|FAILED|msg:|failed=|unreachable=", line)]
        raise RuntimeError("the rendering playbook failed with status %d:\n%s" % (done.returncode, "\n".join(lines[:5] + lines[-40:])))


def attempt(number, work, task):
    """A task that writes its result in work/out/number, or why it could not."""
    message = "{{ rendered.msg | default('') }} {{ rendered.results | default([]) | selectattr('msg', 'defined') | map(attribute='msg') | unique | join(' ') }}"
    return [dict(task, register="rendered", ignore_errors=True),
            {"ansible.builtin.copy": {"dest": str(work / "out" / str(number)), "content": "RENDER ERROR: " + message + "\n", "mode": "0644"},
             "delegate_to": "localhost", "run_once": True, "when": "rendered is failed"}]


def render(tree, work, uses):
    """Render each use of a template, with what exists at its step. Returns their
    texts, in the same order."""
    (work / "out").mkdir(parents=True, exist_ok=True)
    groups = {}
    for number, use in enumerate(uses):
        play, playbook = use["play"], use["playbook"]
        # As in the playbook: its own vars_files, so that a missing one shows.
        files = [str(path) for path in tree.play_vars_files(playbook, play)] if play else [str(p) for p in tree.vars_files]
        task = {"name": str(number), "delegate_to": "localhost", "run_once": True,
                "ansible.builtin.template": dict(use["delimiters"], src=str(use["path"]), dest=str(work / "out" / str(number)), mode="0644")}
        if use["loop"] is not None:
            task["loop"] = use["loop"]
        groups.setdefault(playbook if play else None, []).append(
            {"hosts": play.get("hosts", "all") if play else "all", "gather_facts": False, "vars_files": files,
             "vars": dict(play.get("vars") or {}, **use["vars"]) if play else {},
             "tasks": attempt(number, work, task)})

    def run(group):
        playbook, plays = group
        folder = work / ("run-" + (playbook.name if playbook else ""))
        extra = fixtures(tree, folder, step_of(playbook)[0] if playbook and step_of(playbook) else None)
        run_plays(tree, folder, plays, extra, hosts_of(playbook, extra))
    at_once(run, groups.items())
    results = []
    for number in range(len(uses)):
        path = work / "out" / str(number)
        results.append(path.read_text() if path.exists() else "RENDER ERROR: nothing was written\n")
    return results


def variables(tree, work):
    """The value of every variable of every vars file."""
    extra = fixtures(tree, work)
    (work / "out").mkdir(parents=True, exist_ok=True)
    names = []
    for path in tree.vars_files:
        names += [name for name in tree.parsed[path] if name not in PATH_HELPERS]
    tasks = []
    for number, name in enumerate(sorted(set(names))):
        task = {"ansible.builtin.copy": {"dest": str(work / "out" / str(number)), "mode": "0644",
                                         "content": "{{ {'value': lookup('ansible.builtin.vars', '%s')} | to_json }}" % name},
                "delegate_to": "localhost"}
        tasks += attempt(number, work, task)
    # Each variable is two tasks: see attempt().
    parts = [tasks[start:start + 2 * PART] for start in range(0, len(tasks), 2 * PART)]
    at_once(lambda part: run_plays(tree, work / ("run-%d" % part[0]), [
        {"hosts": "all[0]", "gather_facts": False, "vars_files": [str(p) for p in tree.vars_files], "tasks": part[1]}],
        extra, hosts_of(None, extra)), enumerate(parts))
    values = {}
    for number, name in enumerate(sorted(set(names))):
        text = (work / "out" / str(number)).read_text()
        values[name] = text if text.startswith("RENDER ERROR") else json.loads(text)["value"]
    twice = sorted(name for name in set(names) if names.count(name) > 1)
    return values, twice


# --- The variables each play loads ---------------------------------------------

def missing_variables(tree):
    """The variables of the vars files that a play uses without loading their
    file, which Ansible only tells when the task runs: (playbook, play, name)."""
    definitions = {}
    for path in tree.vars_files:
        definitions.update(tree.parsed[path])
    uses = list(template_uses(tree))
    missing = []
    for playbook in tree.playbooks:
        for index, play in enumerate(tree.parsed[playbook]):
            have = set()
            for path in tree.play_vars_files(playbook, play):
                if path in tree.parsed:
                    have |= set(tree.parsed[path])
                else:
                    missing.append((playbook, index, "no vars file %s" % path))
            pieces = list(strings({k: v for k, v in play.items() if k not in ("vars_files", "tasks")}))
            for task, _, task_vars in tree.play_tasks(play, playbook):
                pieces += list(strings([{k: v for k, v in task.items() if k not in BLOCKS}, task_vars]))
                for key in ("when", "that", "changed_when", "failed_when", "until", "loop"):
                    pieces += ["{{ %s }}" % text for text in strings(task.get(key)) if "{{" not in text]
            pieces += [use["path"].read_text() for use in uses
                       if use["playbook"] == playbook and use["index"] == index and use["path"] and use["path"].is_file()]
            used = set()
            while pieces:
                for jinja in re.findall(r"\{\{.*?\}\}|\{%.*?%\}|\[\[.*?\]\]", pieces.pop(), re.S):
                    for word in set(re.findall(r"(?<![\w.'\"])[a-z_]\w*", jinja)) & set(definitions) - used:
                        used.add(word)
                        pieces += list(strings(definitions[word]))
            missing += [(playbook, index, name) for name in sorted(used - have)]
    return missing


def at_once(function, items):
    """Call function on each item, on half of the processors. Returns the results,
    in order; the first error is raised."""
    with concurrent.futures.ThreadPoolExecutor(max(2, (os.cpu_count() or 2) // 2)) as pool:
        return list(pool.map(function, items))


def side_by_side(commands):
    """Run commands at the same time. Returns the status and the output of each, in
    the order given."""
    def run(command):
        done = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        return done.returncode, done.stdout
    return at_once(run, commands)
