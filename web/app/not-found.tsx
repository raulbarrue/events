import Link from "next/link";

export default function NotFound() {
  return (
    <div className="px-6 py-20 text-center">
      <h1 className="page-title">That page has left the stage</h1>
      <Link href="/" className="btn btn-primary">See what&apos;s on</Link>
    </div>
  );
}
