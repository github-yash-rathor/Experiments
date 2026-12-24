export type SecretSource =
  | "volume"
  | "projected"
  | "envFrom"
  | "env";

export interface PodSecretRef {
  name: string;
  keys: string[];
  sources: SecretSource[];
}

export interface PodSummary {
  name: string;
  namespace: string;
  phase: string;
  secretCount: number;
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
}

export interface DecodedSecret {
  name: string;
  namespace: string;
  type: string | null;
  data: Record<string, string>;
}
