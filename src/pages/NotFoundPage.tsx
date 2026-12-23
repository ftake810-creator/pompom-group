import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-[#15151D] p-12 text-center">
      <p className="font-mono text-sm font-semibold text-[#FF426B]">404</p>
      <h1 className="mt-2 text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-[#999999]">
        The requested route does not exist on POM POM GROUP.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex min-h-[42px] items-center rounded-xl bg-[#ED073B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#FF426B]"
      >
        Return Home
      </Link>
    </div>
  );
}
