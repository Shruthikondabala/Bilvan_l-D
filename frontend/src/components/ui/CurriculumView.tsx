interface Session {
  id?: string;
  title: string;
  objectives?: string;
  duration_min?: number;
  order: number;
}

interface Module {
  id?: string;
  title: string;
  order: number;
  sessions: Session[];
}

export function CurriculumView({ modules }: { modules: Module[] }) {
  if (!modules.length) {
    return <p className="text-gray-400 text-sm">No curriculum yet.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {modules.map((mod) => (
        <div key={mod.id ?? mod.order} className="border border-gray-200 rounded-xl overflow-hidden">
          <div className="bg-gray-50 border-b border-gray-200 px-4 py-2.5 flex items-center gap-2">
            <span className="text-xs font-bold text-gray-400">M{mod.order}</span>
            <span className="text-sm font-semibold text-gray-800">{mod.title}</span>
          </div>
          <div className="divide-y divide-gray-100">
            {mod.sessions.map((s) => (
              <div key={s.id ?? s.order} className="px-4 py-3 flex items-start gap-3">
                <span className="text-xs text-gray-400 w-5 shrink-0 mt-0.5">S{s.order}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-800">{s.title}</div>
                  {s.objectives && (
                    <div className="text-xs text-gray-500 mt-0.5">{s.objectives}</div>
                  )}
                </div>
                {s.duration_min && (
                  <span className="text-xs text-blue-600 shrink-0">{s.duration_min} min</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
