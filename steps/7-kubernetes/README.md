# Step 7: Install Kubernetes

**Result:** a Kubernetes cluster that runs applications in containers, on OpenStack instances.

## What it is

Kubernetes runs applications in *containers*: programs packed with everything they need. You describe what you want, such as "three copies of this application, with a disk". Kubernetes chooses where each one runs, restarts it if it fails, and moves it if a machine stops.

It runs on machines of a cloud, and asks this cloud for disks and load balancers. Here, the cloud is OpenStack, from step 6, and `./deploy` creates the machines there. This is the last layer: your applications go on top.

Some of its words, used below:

| Word | What it is |
|---|---|
| **Node** | A machine of the cluster: here, an instance |
| **Pod** | One or more containers that run together: the smallest thing Kubernetes starts |
| **Service** | One address for all the pods of an application |
| **Namespace** | A folder for the objects of the cluster, to keep applications apart |

You can find why it is built this way in the [“Kubernetes” section of Decisions](../../docs/decisions.md#kubernetes).

## Before you start

- [ ] [Step 6](../6-openstack/README.md) is done

## Run

This step runs automatically, after step 6 succeeds.

## Check

Open `https://<lab host address>:7145`, accept the certificate, and sign in: this is [Headlamp](https://headlamp.dev), the web interface of the cluster. [`labadmin`](../3-single-sign-on/README.md) may do everything.

From the command line, on the control plane:

```sh
ssh -F deploy_data/lab/ssh/config k8s-control sudo kubectl --kubeconfig /etc/kubernetes/admin.conf get nodes
```

Or from your computer, with [`kubectl`](https://kubernetes.io/docs/tasks/tools/), its command line. The cluster's API is inside the lab: open the [tunnel](../../docs/workflow.md#the-tunnel-for-the-rest). The access file that the command reads already sends `kubectl` through it:

```sh
kubectl --kubeconfig deploy_data/lab/kubernetes/kubeconfig get nodes
```

## The administrator without single sign-on

`deploy_data/lab/kubernetes/kubeconfig` holds the cluster's own administrator, which does not need Keycloak. It is also in [the vault](../../docs/workflow.md#passwords-and-keys). **Whoever has this file controls the cluster.**

## What is created

| Instance | Role | vCPUs | Memory | Disk |
|---|---|---|---|---|
| `k8s-control` | Control plane: the cluster's brain | 2 | 4 GiB | 20 GiB, a volume on `fast` |
| `k8s-worker1` to `k8s-worker3` | Workers: run the applications | 4 | 8 GiB | 40 GiB |

Their names, sizes and number are `kubernetes_nodes`, in [`common/vars.yml`](../../common/vars.yml). They live in their own OpenStack project, `kubernetes`, on their own network, behind a router on `external`.

| In the cluster | What it does |
|---|---|
| [Cilium](https://cilium.io) | The network between the containers, and the front door of the web applications ([Gateway API](https://gateway-api.sigs.k8s.io)) |
| [OpenStack controller](https://github.com/kubernetes/cloud-provider-openstack) | Asks OpenStack for a load balancer when an application needs one |
| [Cinder CSI](https://github.com/kubernetes/cloud-provider-openstack/blob/master/docs/cinder-csi-plugin/using-cinder-csi-plugin.md) | Gives an application a disk: a volume in Ceph |
| [Headlamp](https://headlamp.dev) | The web interface |
| [kube-state-metrics](https://github.com/kubernetes/kube-state-metrics) | Describes the cluster's objects as metrics, for the monitoring |

## Use it

**A disk:** ask for a volume with the storage class `standard` (the default) or `fast`. You can find the difference in the [“What is created” section of Ceph](../5-ceph/README.md#what-is-created).

**A web application:** the *Gateway* is the front door of the cluster. Its name is `lab`, in the namespace `gateway`. Add it an `HTTPRoute`, the rule that says which requests go to your application. The lab host's port 7145 leads to that Gateway: Headlamp answers at its root, so give your application a path or a host name of its own.

**Another service (TCP or UDP):** a `Service` of type `LoadBalancer` gets an address of the `external` network. It is reached through the [tunnel](../../docs/workflow.md#reach-the-lab), not directly from your computer.

## How it works

1. Ansible gives Kubernetes its project in OpenStack, with a credential that only manages that project.
2. OpenTofu creates the network, the security rules and the instances.
3. Ansible installs the latest updates on the new instances and restarts them, so that they run the latest kernel.
4. Ansible installs containerd, which runs the containers, and kubeadm, the installer of Kubernetes. It makes the control plane, and joins the workers.
5. It installs, with [Helm](https://helm.sh), a package manager for Kubernetes, Cilium, the OpenStack controller, Cinder CSI, Headlamp and kube-state-metrics.
6. It passes the front door to the lab host's port 7145, and saves the administrator's file.
7. It adds Kubernetes to the [monitoring](../4-monitoring/README.md), and waits until its metrics arrive.

**Single sign-on:** Headlamp sends your browser to Keycloak, and Kubernetes believes the answer. Your group gives your rights. You can find the groups in the [“Add a person” section of Single sign-on](../3-single-sign-on/README.md#add-a-person). Headlamp itself has no rights of its own.

**Monitoring:** the nodes are instances, which cannot reach Prometheus and Loki. They send their metrics and logs, and the logs of the applications, to an entry that only receives. You can find how it is protected in the [“Monitoring” section of Security](../../docs/security.md#monitoring). In Grafana, the **Kubernetes** folder shows the cluster and its pods, and the Lab dashboard shows each node. The nodes send theirs as soon as they exist. Once the cluster works, they also send what Kubernetes says of itself: its objects, its containers, its volumes, its API server and its database, etcd. Only the metrics that the dashboards and the problems use are kept, every 30 seconds. To read them, the agents use an account of Kubernetes, `lab-monitoring`, which may read metrics and nothing else.

## Stops and restarts

The nodes shut down and start with the lab. Each one stops its pods before it shuts down. You can find more in the [“Kubernetes” section of Power off and on](../../docs/power.md#kubernetes).

- **Ended pods stay listed** after a shutdown. To delete them:

  ```sh
  ssh -F deploy_data/lab/ssh/config k8s-control sudo kubectl --kubeconfig /etc/kubernetes/admin.conf delete pods -A --field-selector=status.phase=Failed
  ```

- **A stopped node's volume** takes 2 to 3 minutes to attach to another node: an application with a disk waits that long before it starts there.

---

Next: [Workflow](../../docs/workflow.md)
