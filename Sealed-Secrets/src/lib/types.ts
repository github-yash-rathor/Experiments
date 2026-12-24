export type SecretSource =
  | "volume"
  | "projected"
  | "envFrom"
  | "env"
  | "imagePull"
  | "serviceAccount";

export interface PodSecretRef {
  name: string;
  keys: string[];
  sources: SecretSource[];
}

export interface PodSummary {
  /** Concrete pod name used for API calls (one representative replica). */
  name: string;
  /** Name with trailing -XXXX-XXX stripped (e.g. disti-connector-auto-test-2). */
  displayName: string;
  namespace: string;
  phase: string;
  secretCount: number;
  /** Secret refs extracted from the pod spec (avoids a second fetch on select). */
  secrets: PodSecretRef[];
  serviceAccountName: string | null;
  /** How many pod replicas were collapsed into this row. */
  replicaCount: number;
}

export interface PodSecretsDetail {
  name: string;
  namespace: string;
  phase: string;
  secrets: PodSecretRef[];
}

export interface KubeContextInfo {
  name: string;
  cluster: string | null;
  namespace: string | null;
  current: boolean;
}

export interface ClusterInfo {
  context: string;
  cluster: string | null;
  contexts: KubeContextInfo[];
  authRequired: boolean;
}

export interface DecodedSecretEntry {
  value: string;
  encoding: "utf8" | "base64";
  binary: boolean;
}

export interface DecodedSecret {
  name: string;
  namespace: string;
  type: string | null;
  data: Record<string, DecodedSecretEntry>;
}
