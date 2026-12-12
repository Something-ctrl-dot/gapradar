import Link from "next/link";

export default function LocalOnly({
  title,
  description
}: {
  title: string;
  description: string;
}) {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <section className="space-y-4 rounded-xl border bg-white p-6">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p>{description}</p>
        <p className="text-sm text-slate-600">
          This feature requires the private local research
          workspace. Public visitors can explore historical
          classifications without entering credentials.
        </p>
        <Link href="/dashboard"
          className="inline-block rounded-lg bg-teal-700 px-4 py-2 text-white">
          Explore recorded classifications
        </Link>
        <p>
          <Link href="/" className="text-sm text-teal-700 underline">
            Return to overview
          </Link>
        </p>
      </section>
    </main>
  );
}
