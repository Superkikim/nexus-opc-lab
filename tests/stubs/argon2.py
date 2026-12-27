"""In place of the real one, for pykeepass: it turns the password of a vault into
a key, slowly on purpose, and a simulation opens the vault hundreds of times."""

import hashlib
import importlib
import sys
from pathlib import Path

# The real one is only used for the empty vault that comes with pykeepass, whose
# password is this one.
EMPTY = hashlib.sha256(hashlib.sha256(b"password").digest()).digest()


def real():
    """The real module, which this folder hides."""
    kept, mine = list(sys.path), sys.modules.pop(__name__)
    sys.path = [path for path in kept if Path(path or ".").resolve() != Path(__file__).resolve().parent]
    try:
        return importlib.import_module(__name__)
    finally:
        sys.path, sys.modules[__name__] = kept, mine


class low_level:
    class Type:
        D, ID = 0, 2

    @staticmethod
    def hash_secret_raw(secret, salt, hash_len, type, **cost):
        if secret == EMPTY:
            module = real().low_level
            return module.hash_secret_raw(secret=secret, salt=salt, hash_len=hash_len, type=module.Type(type), **cost)
        return hashlib.blake2b(secret, key=salt, digest_size=hash_len).digest()
