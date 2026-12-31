import { useEffect, useState } from 'react';

const tabs = ['Home', 'New Round', 'Courses', 'Stats', 'History', 'Settings'];

export default function App() {
  const [tab, setTab] = useState(tabs[0]);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener('online', update);
    addEventListener('offline', update);
    return () => { removeEventListener('online', update); removeEventListener('offline', update); };
  }, []);
  return (
    <>
      <header><strong>⛳ ShotCard</strong><span>{online ? '● Online' : '○ Offline'}</span></header>
      <main><h1>{tab}</h1><p>Coming soon.</p></main>
      <nav>{tabs.map(t =>
        <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
    </>
  );
}
