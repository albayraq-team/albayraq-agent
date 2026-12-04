import { useEffect, useState } from 'react';
import { AppShell } from '@/src/components/AppShell';
import { Home } from '@/src/components/Home';
import { AgentStudio } from '@/src/components/agent/AgentStudio';

export default function App() {
  const [path, setPath] = useState<string>(() => window.location.pathname + window.location.search);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(next: string) {
    window.history.pushState({}, '', next);
    setPath(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const pathname = path.split('?')[0];

  if (pathname === '/agent') {
    // Key on the full path so "New request" resets the page.
    return (
      <AppShell onNavigate={navigate}>
        <AgentStudio key={path.includes('run=') ? 'run' : path} />
      </AppShell>
    );
  }

  return (
    <AppShell onNavigate={navigate} showNew={false}>
      <Home onNavigate={navigate} />
    </AppShell>
  );
}
