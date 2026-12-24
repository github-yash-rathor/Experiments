import PodSecretsViewer from "@/components/PodSecretsViewer";

export default function Home() {
  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <PodSecretsViewer />
    </main>
  );
}
