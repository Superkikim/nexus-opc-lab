# Step 7: Install Kubernetes

**Result:** a Kubernetes cluster that runs applications in containers, on OpenStack instances.

> **Status:** planned. The code is written, but it has not run successfully yet.

## Before you start

- [ ] [Step 6](monitoring.md) is done

## Run

Nothing to run: `./deploy` continues from step 6.

If it stops, run it again: it continues where it stopped.

On a lab installed before this step existed, `./deploy` first installs OpenStack's services again, to add its load balancers (Octavia): a full Kolla-Ansible run.

## Check

Open `https://<machine address>:7145`, accept the certificate, and sign in: this is [Headlamp](https://headlamp.dev), the web interface of the cluster. [`labadmin`](identity.md) may do everything.

From the command line, on the control plane:

```sh
ssh -F local_resources/data/ssh/config k8s-control sudo kubectl --kubeconfig /etc/kubernetes/admin.conf get nodes
```

Or from your computer, with [`kubectl`](https://kubernetes.io/docs/tasks/tools/). The cluster's API is inside the lab: open the [tunnel](../workflow.md#reach-the-lab), then:

```sh
kubectl --kubeconfig local_resources/data/kubernetes/kubeconfig get nodes
```

## The administrator without single sign-on

`local_resources/data/kubernetes/kubeconfig` holds the cluster's own administrator, which does not need Keycloak. It is also in [the vault](../workflow.md#passwords-and-keys). **Whoever has this file controls the cluster.**

## What is created

| Instance | Role | vCPUs | Memory | Disk |
|---|---|---|---|---|
| `k8s-control` | Control plane: the cluster's brain | 2 | 4 GiB | 20 GiB, a volume on `fast` |
| `k8s-worker1` to `k8s-worker3` | Workers: run the applications | 4 | 8 GiB | 40 GiB |

Their names, sizes and number are `kubernetes_nodes`, in [`ansible/vars.yml`](../../ansible/vars.yml). They live in their own OpenStack project, `kubernetes`, on their own network, behind a router on `external`.

| In the cluster | What it does |
|---|---|
| [Cilium](https://cilium.io) | The network between the containers, and the front door of the web applications ([Gateway API](https://gateway-api.sigs.k8s.io)) |
| [OpenStack controller](https://github.com/kubernetes/cloud-provider-openstack) | Asks OpenStack for a load balancer when an application needs one |
| [Cinder CSI](https://github.com/kubernetes/cloud-provider-openstack/blob/master/docs/cinder-csi-plugin/using-cinder-csi-plugin.md) | Gives an application a disk: a volume in Ceph |
| [Headlamp](https://headlamp.dev) | The web interface |

## Use it

**A disk:** ask for a volume with the storage class `standard` (the default) or `fast`: see [Ceph](ceph.md#what-is-created).

**A web application:** add an `HTTPRoute` to the Gateway `lab`, in the namespace `gateway`. The machine's port 7145 leads to that Gateway: Headlamp answers at its root, so give your application a path or a host name of its own.

**Another service (TCP or UDP):** a `Service` of type `LoadBalancer` gets an address of the `external` network. It is reached through the [tunnel](../workflow.md#reach-the-lab), not directly from your computer.

## How it works

1. Ansible gives Kubernetes its project in OpenStack, with a credential that only manages that project.
2. OpenTofu creates the network, the security rules and the instances.
3. Ansible installs containerd and kubeadm, makes the control plane, and joins the workers.
4. It installs, with [Helm](https://helm.sh), Cilium, the OpenStack controller, Cinder CSI and Headlamp.
5. It passes the front door to the machine's port 7145, and saves the administrator's file.

**Single sign-on:** Headlamp sends your browser to Keycloak, and Kubernetes believes the answer. Your group gives your rights: see [single sign-on](identity.md#add-a-person). Headlamp itself has none.

**Monitoring:** the nodes send their metrics and logs, and the logs of the applications, to an entry that only receives: see [Security](../security.md). In Grafana, filter on the job `kubernetes` or the source `kubernetes`. The Lab dashboard does not show the cluster yet.

**Power off:** the instances shut down with `compute`, and each node first stops its applications: see [Power off and on](../power.md).

---

Back to the [workflow](../workflow.md)
