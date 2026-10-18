import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';

type Person = {
  id: string; name: string; role: string; year: string; headline: string;
  avatar: string; institution: string; location: string; skills: string[];
  offer?: { description: string; availability: string; status: string } | null;
  reasons?: string[];
};
type Intro = { id: string; message: string; status: string; fromName: string; toName: string };
type Page = 'Find help' | 'My network' | 'Requests' | 'Offers';

const api = async (path: string, init?: RequestInit) => {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The request could not be completed.');
  return data;
};

const examples = [
  'I need feedback on a machine learning project',
  'I would like to practice for a software interview',
  'I am looking for a product mentor',
];
const readSetting = (key: string) => {
  try { return window.localStorage.getItem(key) === 'true'; } catch { return false; }
};

function App() {
  const [people, setPeople] = useState<Person[]>([]);
  const [matches, setMatches] = useState<Person[]>([]);
  const [requests, setRequests] = useState<Intro[]>([]);
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [page, setPage] = useState<Page>('Find help');
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [filter, setFilter] = useState('all');
  const [largerText, setLargerText] = useState(() => readSetting('cg-larger-text'));
  const [highContrast, setHighContrast] = useState(() => readSetting('cg-high-contrast'));
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem('cg-larger-text', String(largerText));
      window.localStorage.setItem('cg-high-contrast', String(highContrast));
    } catch { /* Display preferences still work for this visit if storage is unavailable. */ }
  }, [largerText, highContrast]);

  useEffect(() => {
    const checkConnection = () => api('/api/health')
      .then(() => setConnection('connected'))
      .catch(() => setConnection('offline'));
    checkConnection();
    const timer = window.setInterval(checkConnection, 10000);
    api('/api/people').then(setPeople).catch((reason: Error) => setError(reason.message));
    api('/api/introductions').then(setRequests).catch(() => undefined);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedPerson && dialog && !dialog.open) dialog.showModal();
    if (!selectedPerson && dialog?.open) dialog.close();
  }, [selectedPerson]);

  const visibleMatches = useMemo(
    () => filter === 'available' ? matches.filter(person => person.offer?.status === 'available') : matches,
    [filter, matches],
  );

  async function findConnections(event?: FormEvent) {
    event?.preventDefault();
    if (!goal.trim()) return;
    setLoading(true);
    setError('');
    try {
      const result = await api('/api/match', { method: 'POST', body: JSON.stringify({ text: goal.trim() }) });
      setMatches(result.matches);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function openRequest(person: Person) {
    setSent(false);
    setMessage(`Hi ${person.name.split(' ')[0]}, I am working on a project and would value your perspective.`);
    setSelectedPerson(person);
  }

  async function sendRequest(event: FormEvent) {
    event.preventDefault();
    if (!selectedPerson) return;
    setError('');
    try {
      await api('/api/introductions', {
        method: 'POST',
        body: JSON.stringify({ fromId: 'p-aya', toId: selectedPerson.id, message }),
      });
      setRequests(await api('/api/introductions'));
      setSent(true);
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  async function respondToRequest(id: string, status: 'accepted' | 'declined') {
    setError('');
    try {
      await api(`/api/introductions/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setRequests(await api('/api/introductions'));
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  const pages: Page[] = ['Find help', 'My network', 'Requests', 'Offers'];

  return (
    <div className={`app-shell${largerText ? ' larger-text' : ''}${highContrast ? ' high-contrast' : ''}`}>
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <a className="wordmark" href="#main" aria-label="CommonGround home">CommonGround</a>
        <nav className="main-nav" aria-label="Main navigation">
          {pages.map(item => (
            <button key={item} type="button" className={page === item ? 'nav-link active' : 'nav-link'}
              aria-current={page === item ? 'page' : undefined} onClick={() => setPage(item)}>
              {item}{item === 'Requests' && requests.some(request => request.status === 'pending') && <span className="pending-count" aria-label="pending requests">!</span>}
            </button>
          ))}
        </nav>
        <div className={`connection connection-${connection}`} role="status" aria-live="polite">
          <span className="connection-dot" aria-hidden="true" />
          {connection === 'connected' ? 'Connected' : connection === 'checking' ? 'Connecting…' : 'Offline'}
        </div>
        <details className="display-settings">
          <summary>Display settings</summary>
          <div className="settings-panel">
            <label><input type="checkbox" checked={largerText} onChange={event => setLargerText(event.target.checked)} /> Larger text</label>
            <label><input type="checkbox" checked={highContrast} onChange={event => setHighContrast(event.target.checked)} /> Higher contrast</label>
          </div>
        </details>
      </header>

      <main id="main" tabIndex={-1} className="main-content">
        <div className="page-intro">
          <p className="institution-label">NORTHSTAR INSTITUTE · DEMO NETWORK</p>
          <h1 aria-live="polite">{page === 'Find help' ? 'Find someone who can help.' : page}</h1>
          <p className="intro-copy">
            {page === 'Find help' && 'Tell us what you need. We’ll show you people with relevant experience who are open to helping.'}
            {page === 'My network' && 'Browse the people in this sample alumni community.'}
            {page === 'Requests' && 'See your introduction requests and their current status.'}
            {page === 'Offers' && 'See the kinds of help people in this community have offered.'}
          </p>
        </div>

        {error && !selectedPerson && <div className="alert" role="alert"><span>{error} If this is a connection problem, check that the API is running and your Aura details in .env are correct.</span><button type="button" onClick={() => setError('')} aria-label="Dismiss error">Dismiss</button></div>}

        {page === 'Find help' && <>
          <form className="goal-form" onSubmit={findConnections} aria-busy={loading}>
            <label htmlFor="goal">What would you like help with?</label>
            <p id="goal-help" className="field-help">For example: feedback on a project, interview practice, or career advice.</p>
            <textarea id="goal" aria-describedby="goal-help goal-count" value={goal} maxLength={500}
              onChange={event => setGoal(event.target.value)} placeholder="Write your goal here…" />
            <div className="form-footer"><span id="goal-count" className="character-count">{goal.length} of 500 characters</span>
              <button className="primary-button" type="submit" disabled={loading || !goal.trim()}>
                {loading ? 'Finding people…' : 'Find people who can help'}
              </button>
            </div>
            <div className="examples" aria-label="Example goals">
              <span>Try an example:</span>
              {examples.map(example => <button key={example} type="button" onClick={() => setGoal(example)}>{example}</button>)}
            </div>
          </form>

          <section className="matches-section" aria-labelledby="matches-title">
            <div className="section-heading"><div><h2 id="matches-title">{matches.length ? `People who may help (${visibleMatches.length})` : 'Your matches'}</h2>
              <p role="status" aria-live="polite">{matches.length ? `${visibleMatches.length} possible connection${visibleMatches.length === 1 ? '' : 's'} found. Each match explains why it was suggested.` : 'Your results will appear here.'}</p></div>
              {matches.length > 0 && <div className="filter-control"><label htmlFor="availability">Show</label><select id="availability" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All matches</option><option value="available">Available now</option></select></div>}
            </div>
            {matches.length === 0 ? <div className="empty-state"><h3>Start with what you need.</h3><p>Your recommendations will appear here after you submit a goal.</p></div>
              : visibleMatches.length === 0 ? <div className="empty-state" role="status"><h3>No available matches</h3><p>Try “All matches” or change your goal.</p></div>
              : <div className="people-list">{visibleMatches.map(person => <PersonCard key={person.id} person={person} onRequest={() => openRequest(person)} />)}</div>}
          </section>
        </>}

        {page === 'My network' && <section className="people-list" aria-label="People in your network">
          {people.map(person => <PersonCard key={person.id} person={person} onRequest={() => openRequest(person)} />)}
        </section>}

        {page === 'Offers' && <section className="people-list" aria-label="Community offers">
          {people.filter(person => person.offer).map(person => <PersonCard key={person.id} person={person} onRequest={() => openRequest(person)} />)}
        </section>}

        {page === 'Requests' && <section className="request-list" aria-label="Introduction requests">
          {requests.length === 0 ? <div className="empty-state"><h3>No requests yet</h3><p>After you ask someone for an introduction, it will show here.</p></div>
            : requests.map(request => <article className="request-card" key={request.id}><div className="request-copy"><h2>{request.fromName} to {request.toName}</h2><p>{request.message}</p></div>
              <span className={`status-pill status-${request.status}`}>{request.status}</span>
              {request.status === 'pending' && <div className="response-actions"><span>Demo response:</span><button type="button" onClick={() => respondToRequest(request.id, 'accepted')}>Accept</button><button type="button" onClick={() => respondToRequest(request.id, 'declined')}>Decline</button></div>}
            </article>)}
        </section>}
      </main>

      <dialog className="request-dialog" ref={dialogRef} aria-labelledby="dialog-title"
        onClose={() => { setSelectedPerson(null); setSent(false); }}>
        {selectedPerson && (sent ? <div className="success-message"><h2 id="dialog-title">Request sent</h2><p>Your introduction request to {selectedPerson.name} has been saved.</p><button type="button" className="primary-button" onClick={() => dialogRef.current?.close()}>Done</button></div>
          : <form onSubmit={sendRequest}><button className="dialog-close" type="button" onClick={() => dialogRef.current?.close()} aria-label="Close dialog">Close</button>
            <p className="institution-label">INTRODUCTION REQUEST</p><h2 id="dialog-title">Contact {selectedPerson.name}</h2>
            <p className="dialog-summary">{selectedPerson.offer?.description ?? selectedPerson.headline}</p>
            {error && <div className="alert" role="alert">{error}</div>}
            <label htmlFor="intro-message">Your message</label><textarea id="intro-message" value={message} maxLength={600} onChange={event => setMessage(event.target.value)} required minLength={8} />
            <p className="field-help">Your note is sent to this demo app and saved as a request.</p>
            <button type="submit" className="primary-button" disabled={message.trim().length < 8}>Send request</button>
          </form>)}
      </dialog>
      <footer className="site-footer">CommonGround · Synthetic demo data · Northstar Institute</footer>
    </div>
  );
}

function PersonCard({ person, onRequest }: { person: Person; onRequest: () => void }) {
  return <article className="person-card">
    <div className="person-heading"><div className="initials" aria-hidden="true">{person.avatar}</div><div><h3>{person.name}</h3><p>{person.role} · {person.year}</p></div>
      {person.offer?.status === 'available' && <span className="availability">Available</span>}
    </div>
    <p className="person-headline">{person.headline}</p>
    <p className="person-location">{person.institution} · {person.location}</p>
    {person.offer && <p className="person-offer"><strong>Offers:</strong> {person.offer.description} <span>({person.offer.availability})</span></p>}
    <div className="skills" aria-label="Skills">{person.skills.map(skill => <span key={skill}>{skill}</span>)}</div>
    {person.reasons && person.reasons.length > 0 && <div className="match-explanation"><h4>Why this person matched</h4><ul>{person.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul></div>}
    <button type="button" className="secondary-button" onClick={onRequest}>Ask for an introduction to {person.name}</button>
  </article>;
}

export default App;
