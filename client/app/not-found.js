export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex items-center justify-center p-4">
      <div className="text-center space-y-3">
        <h1 className="text-2xl font-bold font-display">Page Not Found</h1>
        <p className="text-sm text-slate-500">The page you are looking for does not exist.</p>
        <a href="/dashboard" className="inline-block px-4 py-2 bg-[#1D4ED8] text-white text-xs font-bold rounded-xl">
          Go to Dashboard
        </a>
      </div>
    </div>
  );
}
