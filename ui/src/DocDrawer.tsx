import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Drawer } from './Drawer';
import { highlight } from './highlight';
import {
  promptsOf,
  deTex,
  isSeparatorRow,
  parseInline,
  parseMarkdown,
  tableCells,
  type AlertKind,
  type MdToken,
  mermaidSafe,
} from './markdown';
import { api, type DocInfo, type DocVersion, type Project } from './api';

// The two headings the drawer looks for, each accepting the name it used to
// carry: documents written before the rename are still on disk.
const QUESTIONS = /^(open )?questions( for prime)?$/i;
const CHANGE_REQUESTS = /^(change|revision) requests$/i;
const DECISIONS = /^decisions$/i;
const FINDINGS = /^(findings|warnings)$/i;

interface Note {
  line: number | null;
  /** `#3` for a question — the number it carries in the list — else the line's
   *  first words. Fixed when the note is taken: the tray reads it, not the
   *  token index, because the text under the index moves once a request is sent. */
  excerpt: string;
  text: string;
}
// The thread of a question about the whole document, not one of its lines.
const WHOLE = -2;
const isQuestionNote = (n: Note) => n.line !== null && /^#\d+$/.test(n.excerpt);

/** What became of a change request, read from its box and the line under it. */
interface Outcome {
  /** `outgoing` is what this document asks of another; the rest are what others asked of it. */
  state: 'outgoing' | 'waiting' | 'accepted' | 'denied';
  /** The outcome line as written — who did it, when, and why. */
  said: string;
}

interface Decision {
  /** An incoming request is accepted or denied; an outgoing one is accepted (the target is rewritten with it) or discarded. */
  kind: 'incoming' | 'outgoing';
  /** The other document — who asked, or who is asked. */
  other: string;
  reason: string;
  what: 'accept' | 'deny';
  note: string;
}

const keyOf = (r: { from: string; reason: string }) => `in:${r.from}: ${r.reason}`;
const keyOut = (r: { target: string; reason: string }) => `out:${r.target}: ${r.reason}`;

/** SQLite's UTC `YYYY-MM-DD HH:MM:SS`, shown as a local `dd.MM.yyyy HH:mm:ss`. */
function stamp(createdAt: string): string {
  const d = new Date(createdAt.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return createdAt;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/**
 * What the footer collected, kept in the browser so closing the drawer does not
 * throw it away. Tied to the document's version: notes point at line indices,
 * and a rewrite moves every line, so a draft saved against older text is
 * dropped rather than landing on the wrong lines.
 */
const draftKey = (projectId: number, rel: string) => `kx-actions:${projectId}:${rel}`;
function loadDraft(
  projectId: number,
  rel: string,
  version: string,
): { notes: Note[]; decided: Record<string, Decision> } | null {
  try {
    const raw = localStorage.getItem(draftKey(projectId, rel));
    if (!raw) return null;
    const saved = JSON.parse(raw) as {
      version: string;
      notes: Note[];
      decided: Record<string, Decision>;
    };
    return saved.version === version ? { notes: saved.notes, decided: saved.decided } : null;
  } catch {
    return null;
  }
}
function saveDraft(
  projectId: number,
  rel: string,
  version: string,
  notes: Note[],
  decided: Record<string, Decision>,
): void {
  try {
    if (notes.length === 0 && Object.keys(decided).length === 0) {
      localStorage.removeItem(draftKey(projectId, rel));
    } else {
      localStorage.setItem(draftKey(projectId, rel), JSON.stringify({ version, notes, decided }));
    }
  } catch {
    /* storage may be unavailable; the drawer still works for the session */
  }
}

// Ephemeral by design: answers live only in panel state, never in the file.
interface Explain {
  line: number | null;
  question: string;
  answer: string | null; // null = loading
}

export function DocDrawer({
  project,
  doc,
  docs,
  failedError,
  onRetry,
  onClose,
  onChanged,
}: {
  project: Project;
  doc: DocInfo | null;
  /** The whole shelf — the readers of this document are found in it. */
  docs: DocInfo[];
  failedError?: string | null;
  onRetry?: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [content, setContent] = useState('');
  const [version, setVersion] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  // Decisions on the change requests, keyed by `from: reason`, with the note
  // that rides along. They live beside the notes because they are sent with
  // them, in the one rewrite the footer button starts.
  const [decided, setDecided] = useState<Record<string, Decision>>({});
  const [explains, setExplains] = useState<Explain[]>([]);
  const [busy, setBusy] = useState(false);
  // What Apply sent is on its way into a rewrite: the tray keeps showing it,
  // read-only, until the new draft lands and the version changes.
  const [sent, setSent] = useState(false);
  const sentRef = useRef(false);
  sentRef.current = sent;
  // What `sent` is about. The drawer stays mounted across documents and across
  // close and reopen, so without this a tray sent on one document stayed
  // read-only on the next, and stayed forever when the rewrite landed while
  // the drawer was closed.
  const sentFor = useRef<{ rel: string; version: string } | null>(null);
  const clearSent = () => {
    setSent(false);
    sentRef.current = false;
    sentFor.current = null;
    setNotes([]);
    setDecided({});
  };
  const [landed, setLanded] = useState(0);
  const writing = doc?.state === 'writing';
  // No version means the text is still on its way (first open, or the reload
  // after a rewrite): an approve or a save sent now would name no version and
  // be refused, so the buttons wait for it.
  const locked = busy || writing || !version;
  // DESIGN.md drawn, or PROMPTS.md laid out to copy — a look, not the document.
  const [preview, setPreview] = useState(false);
  const drawn = doc?.rel === 'DESIGN.md';
  // Text selected in the preview: asked about like a line. `line` is the block of
  // DESIGN.md that holds it, when one does; -1 when the page drew it from elsewhere.
  const [pick, setPick] = useState<{ line: number; text: string } | null>(null);
  // The box opens in the page, as it does under a line of the document: a gap as
  // tall as the box is put under the selected row, pushing the rest down, and the
  // box sits over the gap — the page is another document, the box cannot go in it.
  const [pickAt, setPickAt] = useState<{ top: number; left: number; width: number } | null>(null);
  const gapRef = useRef<HTMLElement | null>(null);
  // The selected row, marked as a selected line of the document is; `undo` puts it back.
  const rowRef = useRef<{ el: HTMLElement; undo: () => void } | null>(null);
  const placeRef = useRef(() => {});
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pick) {
      gapRef.current?.remove();
      gapRef.current = null;
      rowRef.current?.undo();
      rowRef.current = null;
      return;
    }
    const box = boxRef.current;
    if (!box) return;
    // An answer makes the box taller: the gap grows with it.
    const fit = () => {
      if (gapRef.current) gapRef.current.style.height = `${box.offsetHeight + 12}px`;
      placeRef.current();
    };
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    fit();
    return () => watch.disconnect();
  }, [pick]);
  // A question about the whole document, no line picked: its thread sits in the footer.
  const [whole, setWhole] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // The engine is drafting the brief's change into the editor.
  const [drafting, setDrafting] = useState(false);
  // A drafted change waiting for the reload after Apply: the reload resets the
  // editor, so the draft is opened once the text has been read again.
  const pendingProposal = useRef<{ rel: string; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // The versions list, opened from the document's name.
  const [versionsOpen, setVersionsOpen] = useState(false);
  const versionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!versionsOpen) return;
    const away = (e: MouseEvent) => {
      if (!versionsRef.current?.contains(e.target as Node)) setVersionsOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [versionsOpen]);
  // A click anywhere else closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const away = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [menuOpen]);
  const [proposed, setProposed] = useState(false); // the editor holds a draft the engine wrote
  const [rawEdit, setRawEdit] = useState(false); // …and you asked to type in it rather than read it
  const [err, setErr] = useState<string | null>(null);
  // Template lines the author never replaced: the server names them and
  // refuses once; prime sees the lines and can insist.
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  // What the document said before it was last written, when the chain is intact.
  const [previous, setPrevious] = useState<string | null>(null);
  const [versions, setVersions] = useState<DocVersion[]>([]);
  /** Which recorded version the body is compared against; null = no diff. */
  const [against, setAgainst] = useState<number | null>(null);

  // Track the visible document across async handlers; the drawer instance survives document changes.
  const showing = useRef<string | null>(null);
  useEffect(() => {
    showing.current = doc?.rel ?? null;
  });

  useEffect(() => {
    setEditing(false);
    setPreview(false);
    setWhole(false);
    setProposed(false);
    setRawEdit(false);
    setSelected(null);
    if (sentRef.current && sentFor.current?.rel !== doc?.rel) clearSent();
    if (!sentRef.current) {
      setNotes([]);
      setDecided({});
    }
    setExplains([]);
    setErr(null);
    // Clear prior content before loading so stale text cannot be saved into the new document.
    setContent('');
    setVersion('');
    setDraft('');
    setPrevious(null);
    setVersions([]);
    setAgainst(null);
    if (doc) {
      // Ignore results after effect cleanup; captured doc values alone cannot detect a later selection.
      let cancelled = false;
      api
        .docContent(project.id, doc.rel)
        .then((r) => {
          if (cancelled) return;
          setContent(r.content);
          setVersion(r.version);
          setDraft(r.content);
          if (pendingProposal.current?.rel === doc.rel) {
            setDraft(pendingProposal.current.text);
            setProposed(true);
            setEditing(true);
          }
          pendingProposal.current = null;
          // A draft belongs to one version of the text: when the file moved
          // on, what was noted on the old text is gone with it. What Apply
          // just sent is the exception — it stays on show, read-only, until
          // the rewrite it went into lands.
          // Apply itself moves the file (a request ticked, a line removed), so
          // the first read after it pins the version; a later read that finds
          // another one means the rewrite landed while the drawer was closed.
          if (sentRef.current && sentFor.current) {
            if (sentFor.current.version === '') sentFor.current.version = r.version;
            else if (sentFor.current.version !== r.version) clearSent();
          }
          if (!sentRef.current) {
            const kept = loadDraft(project.id, doc.rel, r.version);
            setNotes(kept?.notes ?? []);
            // A request accepted where it was asked opens ticked here. A draft
            // prime already saved on this version wins over the preset — an
            // untick is a decision too.
            const presumed: Record<string, Decision> = {};
            for (const q of doc.revisionRequests)
              if (q.presumed === 'accept')
                presumed[keyOf(q)] = {
                  kind: 'incoming',
                  other: q.from,
                  reason: q.reason,
                  what: 'accept',
                  note: '',
                };
            setDecided(kept?.decided ?? presumed);
          }
          void api
            .docHistory(project.id, doc.rel)
            .then((h) => {
              if (cancelled) return;
              setVersions(h.versions);
              const head = h.versions[0];
              if (!head) return;
              // The file on disk is the recorded head: walk back to the last
              // version whose BODY differs. Approving records a version that
              // changes only `status:`, and diffing against that one would say
              // nothing changed when a whole rewrite did.
              //
              // The file has moved past the head — kortext ticked a request or
              // appended a recheck's line without recording — then the head is
              // the last known text, and what moved since is exactly the diff.
              setAgainst(
                head.sha === r.version
                  ? (h.versions.slice(1).find((v) => v.bodySha !== head.bodySha)?.id ?? null)
                  : head.id,
              );
            })
            .catch(() => {});
        })
        .catch((e) => {
          if (!cancelled) setErr(e.message);
        });
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.rel, project.id, landed]);

  // The body is fetched once per document; a rewrite that lands while the
  // drawer is open would otherwise stay invisible behind the old text. When
  // the row stops saying writing, the text is read again.
  const wasWriting = useRef(false);
  useEffect(() => {
    if (wasWriting.current && !writing) {
      clearSent();
      setLanded((n) => n + 1);
    }
    wasWriting.current = writing;
  }, [writing]);
  // A run that fell over rewrote nothing: what was sent comes back as a draft
  // to edit or send again, not a read-only tray with no way out.
  useEffect(() => {
    if (doc?.state === 'failed' && sentRef.current) clearSent();
  }, [doc?.state]);

  // Keep what the footer collected, so closing the drawer does not lose it.
  useEffect(() => {
    if (doc && version) saveDraft(project.id, doc.rel, version, notes, decided);
  }, [notes, decided, doc, version, project.id]);

  // The chosen baseline, fetched on its own so the picker costs one request
  // rather than a reload of the document.
  useEffect(() => {
    if (against === null) {
      setPrevious(null);
      return;
    }
    let cancelled = false;
    api
      .docVersionText(project.id, against)
      .then((t) => {
        if (!cancelled) setPrevious(t.content);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [against, project.id]);

  // Engine-written files hard-wrap prose at ~80 chars; the tokenizer is
  // line-oriented, so consecutive para/quote lines are merged back into one
  // flowing block (the thread anchors at paragraph granularity).
  const tokens = useMemo(() => {
    const all = mergeWrappedLines(parseMarkdown(stripFrontmatter(content)));
    // Hide empty question sections.
    const dropEmpty = (tokens: typeof all, heading: RegExp) => {
      const start = tokens.findIndex(
        (t) =>
          (t.kind === 'h1' || t.kind === 'h2' || t.kind === 'h3') && heading.test(t.text.trim()),
      );
      if (start === -1) return tokens;
      const after = tokens.slice(start + 1);
      const end = after.findIndex((t) => t.kind === 'h1' || t.kind === 'h2' || t.kind === 'h3');
      const body = end === -1 ? after : after.slice(0, end);
      // A "*None — …*" line is how a small model leaves the section empty.
      const used = body.some(
        (t) =>
          t.kind !== 'blank' &&
          t.kind !== 'rule' &&
          !/^\[.*\]$/.test(t.text.trim()) &&
          !/^[*_]*\s*(none|nothing|n\/a|yok)\b/i.test(t.text.trim()),
      );
      return used ? tokens : [...tokens.slice(0, start), ...(end === -1 ? [] : after.slice(end))];
    };
    return dropEmpty(dropEmpty(all, QUESTIONS), CHANGE_REQUESTS);
  }, [content]);
  // The preview's selection handler is bound once per page load; it reads the latest tokens here.
  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;

  // The answer names its own author. Asking the global engine setting instead
  // signed codex's answers as claude whenever the project ran on the other one.
  // The project's own engine is the right guess while the answer is still coming.
  const [answerBy, setAnswerBy] = useState(project.engine ?? 'agent');

  // Distinguish questions for this document from change requests sent to another document.
  const [openQ, changeReq, outcomes, trailers, ledger, records] = useMemo(() => {
    const asks = new Set<number>();
    const demands = new Set<number>();
    // The ledger: a decision is one thing — the request, and the reason under
    // it — so the reason line is folded into the request's block rather than
    // shown, or selected, on its own.
    const ledger = new Map<number, string>();
    // Decisions and Findings are records kortext and prime append; that they
    // grew is known, and painting them as changes only distracts from the text.
    const records = new Set<number>();
    // A change request in the body is read as a status, not a checkbox: the
    // box looked like something to do, and the outcome line under it said in a
    // sentence what one word says. The word replaces both; the sentence stays
    // in the file and in the tooltip.
    const outcomes = new Map<number, Outcome>();
    const trailers = new Set<number>();
    let section: 'ask' | 'demand' | 'decision' | 'finding' | null = null;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i]!;
      if (t.kind === 'h1' || t.kind === 'h2' || t.kind === 'h3') {
        section = QUESTIONS.test(t.text.trim())
          ? 'ask'
          : CHANGE_REQUESTS.test(t.text.trim())
            ? 'demand'
            : DECISIONS.test(t.text.trim())
              ? 'decision'
              : FINDINGS.test(t.text.trim())
                ? 'finding'
                : null;
      }
      if (section === 'ask') asks.add(t.index);
      if (section === 'decision' || section === 'finding') records.add(t.index);
      if (section === 'decision' && t.kind === 'bullet' && (t.depth ?? 0) === 0) {
        const next = tokens[i + 1];
        const why = next && next.kind === 'bullet' && (next.depth ?? 0) > 0 ? next : null;
        ledger.set(t.index, why?.text.trim() ?? '');
        if (why) trailers.add(why.index);
      }
      if (section !== 'demand' || t.kind !== 'bullet') continue;
      // One heading, two directions. A line `from` another document is what it
      // asked of this one — waiting, accepted or denied here. A bare line is
      // what this document asks of another; it goes there on approval. With a
      // box or without: an older agent wrote the line bare, all the same.
      const task = t.text.match(/^(?:\[([ xX])\]\s*)?(from\s+)?`([A-Za-z][\w./-]*\.md)`/);
      if (!task) continue;
      const box = task[1] ?? ' ';
      const incoming = !!task[2];
      // Highlight only open requests; keep settled requests visible as history.
      if (box === ' ') demands.add(t.index);
      const next = tokens[i + 1];
      const trailer =
        next && next.kind === 'bullet' && (next.depth ?? 0) > (t.depth ?? 0) ? next : null;
      if (trailer) trailers.add(trailer.index);
      const said = trailer?.text.trim() ?? '';
      const state =
        box === ' '
          ? incoming
            ? 'waiting'
            : 'outgoing'
          : /^(denied|dismissed)/i.test(said)
            ? 'denied'
            : 'accepted';
      outcomes.set(t.index, {
        state,
        said: state === 'outgoing' ? `Goes to ${task[3]} when you approve this document` : said,
      });
    }
    return [asks, demands, outcomes, trailers, ledger, records] as const;
  }, [tokens]);

  // The questions themselves, in the order the body numbers them. The panel
  // lists them; the body still shows them where they were written. Only a draft
  // asks them — the server files an approved document as settled, and a list
  // asking for answers there would contradict the shelf it sits on.
  const questions = useMemo(
    () =>
      (doc?.status === 'draft' ? tokens : [])
        .filter((t) => t.kind === 'bullet' && openQ.has(t.index) && t.text.trim())
        .map((t, i) => ({
          index: t.index,
          no: i + 1,
          text: t.text.trim().replace(/^[-*+]\s*/, ''),
        })),
    [tokens, openQ, doc?.status],
  );

  // What the body shows. Whatever the Action Needed list above already asks —
  // a draft's questions, and every waiting request — is not repeated
  // underneath. The tokens keep their indices; only the view narrows.
  const shown = useMemo(() => {
    const kept = tokens.filter(
      (t) =>
        !trailers.has(t.index) &&
        !(doc?.status === 'draft' && openQ.has(t.index)) &&
        !(
          doc?.status !== 'uninitialized' &&
          ['waiting', 'outgoing'].includes(outcomes.get(t.index)?.state ?? '')
        ),
    );
    // A heading left with nothing under it — every request asked above — goes too.
    const isHead = (t: MdToken) => t.kind === 'h1' || t.kind === 'h2' || t.kind === 'h3';
    return kept.filter((t, i) => {
      if (!isHead(t) || !CHANGE_REQUESTS.test(t.text.trim())) return true;
      const next = kept.slice(i + 1).find((u) => u.kind !== 'blank' && u.kind !== 'rule');
      return !!next && !isHead(next);
    });
  }, [tokens, openQ, trailers, outcomes, doc?.status]);

  // Anything owed on this document goes into one list under one button.
  const actionNeeded =
    doc !== null &&
    doc.status !== 'uninitialized' &&
    (doc.revisionRequests.length > 0 || doc.outgoing.length > 0 || questions.length > 0);

  // Use question numbers in note labels instead of truncated excerpts.
  const qNo = useMemo(() => new Map(questions.map((q) => [q.index, q.no])), [questions]);

  /**
   * What this write changed, compared block by block rather than line by line.
   *
   * The engine hard-wraps prose, so a rewrite re-wraps it; comparing raw lines
   * paints a whole paragraph green for one changed word. Tokens survive that,
   * and the maps are keyed by `token.index` — the same identity the notes, the
   * question numbers and the scroll anchors use — so nothing that points at a
   * line has to know a diff exists.
   */
  const [changed, replaced] = useMemo(() => {
    const none: [Set<number>, Map<number, MdToken[]>] = [new Set(), new Map()];
    if (previous === null) return none;
    const before = mergeWrappedLines(parseMarkdown(stripFrontmatter(previous)));
    const after = mergeWrappedLines(parseMarkdown(stripFrontmatter(content)));
    const marks = new Set<number>();
    const gone = new Map<number, MdToken[]>();
    // A hunk is a run of removed and added blocks with nothing kept between
    // them. Inside it the i-th removed block is read as what the i-th added
    // block replaced — a rewritten paragraph pairs with its own old text, not
    // with the first new block in sight. Leftover old blocks go to the last new
    // one; a hunk with nothing added hands its old blocks to the next kept block.
    let removed: MdToken[] = [];
    let added: MdToken[] = [];
    const settle = (fallback?: MdToken) => {
      if (added.length > 0) {
        added.forEach((a, i) => {
          const old = i < added.length - 1 ? removed.slice(i, i + 1) : removed.slice(i);
          if (old.length > 0) gone.set(a.index, old);
        });
      } else if (removed.length > 0 && fallback) {
        gone.set(fallback.index, removed);
      }
      removed = [];
      added = [];
    };
    for (const d of lcsDiff(before, after, (t) => `${t.kind}\u0000${t.text}`)) {
      if (d.item.kind === 'blank' || d.item.kind === 'rule') continue;
      if (d.sign === '-') {
        removed.push(d.item);
        continue;
      }
      if (d.sign === '+') {
        marks.add(d.item.index);
        added.push(d.item);
        continue;
      }
      settle(d.item);
    }
    settle();
    return [marks, gone] as [Set<number>, Map<number, MdToken[]>];
  }, [previous, content]);

  // A run of new blocks is one addition, and says so once: the mark sits on the
  // first block of the run. A block that replaced something keeps its own mark,
  // because it is the only place the old text can be opened from.
  const leads = useMemo(() => {
    const out = new Set<number>();
    let inRun = false;
    shown.forEach((t, i) => {
      if (t.kind === 'blank' || t.kind === 'rule') return;
      const isNew = changed.has(t.index) && !replaced.has(t.index);
      if (replaced.has(t.index) || (isNew && !inRun)) out.add(i);
      inRun = isNew;
    });
    return out;
  }, [shown, changed, replaced]);

  // A note marks its line, and the mark is what the footer row shows: a question
  // keeps the number it already carries, any other line takes the next letter.
  // A question keeps the number the list gave it; a noted line is numbered in
  // the order it was first noted. The tray says which is which.
  const lineLabel = useMemo(() => {
    const m = new Map<number, string>();
    let n = 0;
    for (const note of notes) {
      if (note.line === null || m.has(note.line)) continue;
      m.set(note.line, isQuestionNote(note) ? note.excerpt : `#${++n}`);
    }
    return m;
  }, [notes]);

  if (!doc)
    return (
      <Drawer open={false} onClose={onClose}>
        {null}
      </Drawer>
    );

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Revision = the producing step re-runs with the notes; the doc comes back
  // as a fresh draft. The chain resumes on its own afterwards.
  const requestRevision = () =>
    act(async () => {
      await api.reviseDoc(
        project.id,
        doc.rel,
        notes.map((n) => (n.excerpt ? `[${n.excerpt}] ${n.text}` : n.text)),
      );
      setNotes([]);
      onClose();
    });

  // Everything the footer collected goes in one press: the answers and notes,
  // the accepted requests and the denied ones. One press, because they all
  // rewrite this document and a document is rewritten once.
  const decisions = Object.values(decided);
  const accepting = decisions.filter((d) => d.kind === 'incoming' && d.what === 'accept');
  const denying = decisions.filter((d) => d.kind === 'incoming' && d.what === 'deny');
  const sending = decisions.filter((d) => d.kind === 'outgoing' && d.what === 'accept');
  const discarding = decisions.filter((d) => d.kind === 'outgoing' && d.what === 'deny');
  const written = doc?.hasProducingStep ?? false;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  // An answer to a listed question and a note on a line are counted apart —
  // they read differently, and prime should see which is which before pressing.
  const answered = notes.filter(isQuestionNote).length;
  const remarks = notes.length - answered;
  // No agent writes this document: what is answered, noted or accepted becomes one
  // drafted change in the editor, which prime reads and saves.
  const drafted = written ? '' : ' — drafted into the editor for you to save';
  const summary = [
    answered > 0 ? plural(answered, 'question answered', 'questions answered') + drafted : null,
    remarks > 0 ? plural(remarks, 'note added', 'notes added') + drafted : null,
    accepting.length > 0
      ? plural(accepting.length, 'request accepted', 'requests accepted') + drafted
      : null,
    denying.length > 0 ? plural(denying.length, 'request rejected', 'requests rejected') : null,
    sending.length > 0
      ? plural(sending.length, 'request accepted', 'requests accepted') +
        ` — ticked on ${[...new Set(sending.map((r) => r.other.replace(/\.md$/, '')))].join(', ')}, still yours to change there`
      : null,
    discarding.length > 0
      ? plural(discarding.length, 'request rejected', 'requests rejected')
      : null,
  ].filter(Boolean);
  const applyAll = () =>
    act(async () => {
      // On the brief an accept is drafted, not settled: with nothing else
      // decided there is nothing to send, and the server refuses an empty settle.
      const settling = written || denying.length > 0 || sending.length > 0 || discarding.length > 0;
      if (settling)
        await api.settleRequests(project.id, {
          rel: doc.rel,
          apply: written
            ? accepting.map(({ other, reason, note }) => ({ from: other, reason, note }))
            : [],
          deny: denying.map(({ other, reason, note }) => ({ from: other, reason, note })),
          answers: written
            ? notes.map((n) => (n.excerpt ? `[${n.excerpt}] ${n.text}` : n.text))
            : [],
          send: sending.map(({ other, reason }) => ({ target: other, reason })),
          discard: discarding.map(({ other, reason }) => ({ target: other, reason })),
        });
      // Answers and accepted requests go into a rewrite, and the tray shows
      // them as sent until it lands. A send or a discard alone edits the file
      // at once and is done: nothing to wait for, so the tray empties.
      // No agent writes this document: the accepted requests and prime's notes
      // become one drafted change in the editor, which prime saves — what Draft
      // the change on a row does, reached from the button everyone presses.
      if (!written && (accepting.length > 0 || notes.length > 0)) {
        const rel = doc.rel;
        setDrafting(true);
        const { proposal } = await api
          .proposeRevision(
            project.id,
            rel,
            notes.map((n) => (n.excerpt ? `[${n.excerpt}] ${n.text}` : n.text)),
          )
          .finally(() => setDrafting(false));
        if (showing.current === rel) pendingProposal.current = { rel, text: proposal };
      }
      const rewriting = written && (notes.length > 0 || accepting.length > 0);
      if (rewriting) {
        setSent(true);
        sentRef.current = true;
        sentFor.current = { rel: doc.rel, version: '' };
      } else {
        setNotes([]);
        setDecided({});
      }
      // Either way the text in the drawer is behind the file until read again
      // — and an approve sent on the old version would be refused.
      setLanded((n) => n + 1);
    });

  // Keep multi-turn Q&A in drawer state only.
  const ask = (line: number, question: string, excerpt?: string) => {
    const token = tokens.find((t) => t.index === line);
    const history = explains
      .filter((x) => x.line === line && x.answer !== null)
      .map((x) => ({ q: x.question, a: x.answer as string }));
    const entry: Explain = { line, question, answer: null };
    setExplains((xs) => [...xs, entry]);
    api
      .explainDoc(project.id, doc.rel, excerpt ?? token?.text ?? '', question, history)
      .then((r) => {
        setAnswerBy(r.answeredBy);
        setExplains((xs) => xs.map((x) => (x === entry ? { ...x, answer: r.answer } : x)));
      })
      .catch((e) =>
        setExplains((xs) =>
          xs.map((x) => (x === entry ? { ...x, answer: `Error: ${e.message}` } : x)),
        ),
      );
  };

  // Instant, not smooth: the drawer is a transformed ancestor, and Chrome's
  // smooth path silently does nothing inside one.
  const goTo = (id: string) => {
    setSelected(null);
    document.getElementById(id)?.scrollIntoView({ block: 'center' });
  };
  // A placeholder the server named: the block that holds that line, scrolled to and selected.
  const jumpToText = (line: string) => {
    const hit = tokens.find((t) => t.text.split('\n').some((l) => l.trim() === line));
    if (!hit) return;
    document.getElementById(`kx-line-${hit.index}`)?.scrollIntoView({ block: 'center' });
    setSelected(hit.index);
  };

  const addLineNote = (line: number, text: string) => {
    const token = tokens.find((t) => t.index === line);
    const no = qNo.get(line);
    setNotes((ns) => [
      ...ns,
      { line, excerpt: no ? `#${no}` : (token?.text?.slice(0, 60) ?? ''), text },
    ]);
  };

  const approve = (force = false) =>
    act(async () => {
      setPlaceholders([]);
      try {
        await api.approveDoc(project.id, doc.rel, version, force);
      } catch (e) {
        const left = (e as { body?: { placeholders?: string[] } }).body?.placeholders;
        if (left?.length) setPlaceholders(left);
        throw e;
      }
      onClose();
    });

  // Saving a proposal settles the requests it was drafted from. A hand edit
  // never does: nothing checks what it changed, so the requests stay open and
  // are decided as any other — accepted, the agent rewrites with the edit in view.
  const saveEdit = () =>
    act(async () => {
      const saved = await api.saveDoc(project.id, doc.rel, draft, version, proposed);
      setContent(saved.content);
      setVersion(saved.version);
      setDraft(saved.content);
      setEditing(false);
      setProposed(false);
      setRawEdit(false);
    });

  // What stands between this draft and Approve, said in the footer.
  const approveBlocked =
    doc.openQuestions && doc.outgoing.length > 0
      ? 'Answer the open questions and decide the outgoing requests first.'
      : doc.openQuestions
        ? 'Answer the open questions first.'
        : doc.outgoing.length > 0
          ? 'Decide the outgoing requests first.'
          : null;
  // Apply rewrites once, so it waits until every Action Needed row is
  // decided: each question answered, each request accepted or rejected. Notes
  // on lines are extra and never counted.
  const answeredLines = new Set(notes.map((n) => n.line).filter((l) => l !== null));
  const owed = actionNeeded
    ? questions.length + doc.revisionRequests.length + doc.outgoing.length
    : 0;
  const settled = actionNeeded
    ? questions.filter((q) => answeredLines.has(q.index)).length +
      doc.revisionRequests.filter((r) => keyOf(r) in decided).length +
      doc.outgoing.filter((r) => keyOut(r) in decided).length
    : 0;
  const undecided = owed - settled;
  const canApply = summary.length > 0 && undecided === 0;
  const footLine = drafting
    ? 'The agent is writing the change — it opens in the editor for you to read and save.'
    : sent || writing
      ? summary.length > 0
        ? `${summary.join(' — ')} — sent; the document is being rewritten.`
        : 'The document is being rewritten.'
      : undecided > 0
        ? `${settled} of ${owed} decided — decide the rest, then Apply.`
        : summary.length > 0
          ? `${summary.join(' — ')}.`
          : doc.status === 'draft'
            ? doc.naProposed
              ? 'The author says this document does not apply here.'
              : (approveBlocked ?? '')
            : !written
              ? 'No agent writes this document — use Edit, or note lines and Apply for a drafted change.'
              : '';

  const isBrief = doc?.rel === 'BRIEF.md';
  const doEdit = () => {
    setMenuOpen(false);
    setPreview(false);
    setEditing(true);
  };
  // A copy of the document as a file — .kortext/ is hidden, so a file picker
  // will not show it; a design AI wants it handed over.
  const doExport = () => {
    setMenuOpen(false);
    const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };
  // Tokens read better drawn than tabulated; the page is rendered from this
  // same file, so it is never out of date.
  const doPreview = () => {
    setMenuOpen(false);
    setPreview(!preview);
  };

  // Load the proposed revision into the editor; do not save it automatically.
  return (
    <LinkProject.Provider value={project}>
      <Drawer open={!!doc} onClose={onClose} width={880}>
        <div className="dr-head">
          <div className="dr-ident">
            <div className="dr-title">
              {/* The name opens the versions: pick one and the body shows what
                changed since it. The name itself looks as it always did. */}
              {!editing && against !== null ? (
                <div className="kx-menu" ref={versionsRef}>
                  <button
                    className="kx-version-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={versionsOpen}
                    title="Show what changed since an earlier version"
                    onClick={() => setVersionsOpen(!versionsOpen)}
                  >
                    <span className="kx-doc-name">{doc.name}.md</span>
                    {/* lucide chevron-down (ISC) */}
                    <svg
                      className="kx-version-chevron"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                  {versionsOpen && (
                    <div className="kx-menu-list kx-versions" role="listbox">
                      <div className="kx-versions-head">Show changes since</div>
                      {versions
                        .filter((v) => v.sha !== version)
                        .map((v) => (
                          <button
                            key={v.id}
                            role="option"
                            aria-selected={v.id === against}
                            className="mono"
                            onClick={() => {
                              setAgainst(v.id);
                              setVersionsOpen(false);
                            }}
                          >
                            <span className="kx-versions-tick">{v.id === against ? '✓' : ''}</span>
                            {stamp(v.created_at)}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              ) : (
                <span className="kx-doc-name">{doc.name}.md</span>
              )}
              <StatusBadge doc={doc} />
            </div>
          </div>
          <div className="dr-actions">
            {/* The design is looked at often, the prompts copied often: each sits in
                view, not in the menu. In either only Close shows, back to the document. */}
            {!editing &&
              !preview &&
              doc.status !== 'uninitialized' &&
              (drawn || doc.rel === 'PROMPTS.md') && (
                <button className="btn btn-secondary" onClick={doPreview}>
                  {drawn ? 'Preview' : 'Prompts'}
                </button>
              )}
            {/* The brief is the one document prime writes: its Edit sits in view. */}
            {!editing && !preview && isBrief && doc.status !== 'uninitialized' && (
              <button className="btn btn-secondary" disabled={locked} onClick={doEdit}>
                Edit
              </button>
            )}
            {/* What is done to the document rather than decided about it. */}
            {!editing && !preview && doc.status !== 'uninitialized' && (
              <div className="kx-menu" ref={menuRef}>
                <button
                  className="btn btn-secondary kx-menu-btn"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  title="More"
                  onClick={() => setMenuOpen(!menuOpen)}
                >
                  ⋯
                </button>
                {menuOpen && (
                  <div className="kx-menu-list" role="menu">
                    {!isBrief && (
                      <button role="menuitem" disabled={locked} onClick={doEdit}>
                        Edit
                      </button>
                    )}
                    <button role="menuitem" onClick={doExport}>
                      Export
                    </button>
                  </div>
                )}
              </div>
            )}
            {/* The preview is a look, not the document: nothing is approved from it. */}
            {!editing && !preview && doc.status === 'draft' && (
              <button
                className="btn btn-success"
                disabled={
                  locked || sent || drafting || approveBlocked !== null || summary.length > 0
                }
                title={
                  summary.length > 0
                    ? 'Apply what you decided first — the document is approved as it will be rewritten'
                    : (approveBlocked ??
                      (doc.naProposed
                        ? 'The author says this document does not apply here — approving agrees, and settles it as n/a. Disagree? Add a note and apply it.'
                        : ''))
                }
                onClick={() => approve()}
              >
                {doc.naProposed ? 'Approve n/a' : 'Approve'}
              </button>
            )}
            {/* Editing is left by Discard or Save, at the bottom. */}
            {/* In the preview, Close goes back to the document, not out of it. */}
            {!editing && (
              <button
                className="btn btn-secondary"
                onClick={preview ? () => setPreview(false) : onClose}
              >
                Close
              </button>
            )}
          </div>
        </div>
        <div
          className={
            preview ? `dr-body ${drawn ? 'dr-body-preview' : 'dr-body-prompts'}` : 'dr-body'
          }
        >
          {preview && !drawn && <PromptList prompts={promptsOf(content)} />}
          {preview && drawn && (
            // The preview document has independent theme controls.
            <iframe
              className="kx-doc-preview"
              title={`${doc.name} — design tokens`}
              src={`/api/projects/${project.id}/docs/design-preview`}
              onLoad={(e) => {
                setPick(null);
                const frame = e.currentTarget;
                const win = frame.contentWindow;
                if (!win) return;
                const page = win.document;
                placeRef.current = () => {
                  const gap = gapRef.current;
                  if (!gap) return;
                  const r = gap.getBoundingClientRect();
                  const f = frame.getBoundingClientRect();
                  const body = frame.parentElement!.getBoundingClientRect();
                  setPickAt({
                    top: f.top - body.top + r.top + 6,
                    left: f.left - body.left + r.left,
                    width: r.width,
                  });
                };
                // Only a section's heading is picked: the talk is about the section as
                // a whole — Components, Color — never one card or row of it.
                const hover = page.createElement('style');
                hover.textContent = 'section>h2{cursor:pointer}section>h2:hover{color:var(--ink)}';
                page.head.append(hover);
                page.addEventListener('click', (ev) => {
                  const head = (ev.target as Element).closest<HTMLElement>('section > h2');
                  if (!head) return;
                  // A second click on the picked heading closes it, as on a line.
                  if (rowRef.current?.el === head) return setPick(null);
                  gapRef.current?.remove();
                  rowRef.current?.undo();
                  const gap = page.createElement('div');
                  head.after(gap);
                  gapRef.current = gap;
                  // The page has its own palette and may be in the other theme than the
                  // panel: a see-through blue wash reads on both, the bar in the panel's blue.
                  const blue = getComputedStyle(document.documentElement).getPropertyValue(
                    '--blue',
                  );
                  const wash = `color-mix(in srgb, ${blue} 10%, transparent)`;
                  const was = [
                    head.style.background,
                    head.style.paddingLeft,
                    head.style.marginLeft,
                  ];
                  // Widened 8px to the left, text kept in place: a 3px bar, then the wash.
                  head.style.background = `linear-gradient(90deg, ${blue} 0 3px, ${wash} 3px)`;
                  head.style.paddingLeft = '8px';
                  head.style.marginLeft = '-8px';
                  rowRef.current = {
                    el: head,
                    undo: () =>
                      ([head.style.background, head.style.paddingLeft, head.style.marginLeft] =
                        was),
                  };
                  const title = head.textContent?.trim() ?? '';
                  const desc = head.nextElementSibling?.matches('p.desc')
                    ? head.nextElementSibling.textContent?.trim()
                    : '';
                  // The DESIGN.md heading the section is drawn from, when one names it;
                  // Components has none — it is built from the tokens.
                  const hit = tokensRef.current.find(
                    (t) =>
                      /^h[1-4]$/.test(t.kind) && t.text.toLowerCase().includes(title.toLowerCase()),
                  );
                  setExplains((xs) => xs.filter((x) => x.line !== -1));
                  setPick({
                    line: hit?.index ?? -1,
                    text: `The preview's ${title} section${desc ? ` — ${desc}` : ''}`.slice(0, 300),
                  });
                });
                win.addEventListener('scroll', () => placeRef.current());
              }}
            />
          )}
          {preview && pick && (
            <div className="kx-ask-box kx-ask-inline" ref={boxRef} style={pickAt ?? undefined}>
              <LineThread
                thread={explains.filter((x) => x.line === pick.line)}
                active
                answerBy={answerBy}
                onAsk={(q) => ask(pick.line, q, pick.text)}
                onNote={(text) => {
                  if (pick.line >= 0) addLineNote(pick.line, text);
                  else
                    setNotes((ns) => [
                      ...ns,
                      { line: null, excerpt: pick.text.slice(0, 60), text },
                    ]);
                  setPick(null);
                }}
                onClose={() => {
                  setExplains((xs) => xs.filter((x) => x.line !== -1));
                  setPick(null);
                }}
              />
            </div>
          )}
          {err && (
            <div className="kx-error">
              {err}
              {placeholders.length > 0 && (
                <>
                  <ul className="kx-error-lines mono">
                    {placeholders.map((l) => (
                      <li key={l}>
                        <button className="kx-error-line" onClick={() => jumpToText(l)}>
                          {l}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button
                    className="btn btn-link-danger"
                    disabled={busy}
                    onClick={() => approve(true)}
                  >
                    Approve anyway
                  </button>
                </>
              )}
            </div>
          )}
          {failedError && !editing && (
            <div className="kx-doc-changebar kx-doc-failbar">
              <div className="kx-changebar-head">
                The last attempt to write this document failed.
              </div>
              <div className="kx-cmd-hint">{failedError}</div>
              {onRetry && (
                <div className="kx-changebar-actions">
                  <button className="btn btn-primary" onClick={onRetry}>
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}
          {!editing && <RelatedDocuments doc={doc} docs={docs} />}
          {!editing && !failedError && doc.status === 'uninitialized' && (
            <NotWritten doc={doc} docs={docs} />
          )}
          {doc.dependentOn.length > 0 && !editing && (
            <div className="kx-doc-dependbar">
              <span className="mono">
                {doc.dependentOn.map((d) => d.replace(/\.md$/, '')).join(', ')}
              </span>{' '}
              — an input of this document is moving. Nothing is wrong yet; when it settles, this one
              is read against it again and you are told if it has to change.
            </div>
          )}
          {actionNeeded && !editing && (
            <ActionNeeded
              project={project}
              doc={doc}
              questions={questions}
              explains={explains}
              answerBy={answerBy}
              onAsk={ask}
              // A question has one answer. A second Add answer replaces the first
              // rather than sending the agent two answers to reconcile.
              onNote={(line, text) => {
                setNotes((ns) => ns.filter((n) => n.line !== line));
                addLineNote(line, text);
              }}
              answered={new Set(notes.map((n) => n.line).filter((l): l is number => l !== null))}
              decided={decided}
              onDecide={(r, what, note) =>
                setDecided((d) => ({
                  ...d,
                  [keyOf(r)]: { kind: 'incoming', other: r.from, reason: r.reason, what, note },
                }))
              }
              onDecideOut={(r, what, note) =>
                setDecided((d) => ({
                  ...d,
                  [keyOut(r)]: { kind: 'outgoing', other: r.target, reason: r.reason, what, note },
                }))
              }
              onCloseThread={(line) => setExplains((xs) => xs.filter((x) => x.line !== line))}
            />
          )}
          {editing ? (
            <>
              {proposed && (
                <div className="kx-changebar-head">
                  Drafted by the agent from the request above. Nothing is saved until you press Save
                  — read it, change what you want, then Save and approve.
                </div>
              )}
              {proposed && !rawEdit ? (
                <ProposalDiff before={content} after={draft} onEdit={() => setRawEdit(true)} />
              ) : (
                <textarea
                  className="kx-editor mono"
                  aria-label="Document text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
              )}
            </>
          ) : (
            <div className="kx-doc">
              {shown.map((t, i) => (
                <div key={t.index} id={`kx-line-${t.index}`}>
                  <DocBlock
                    token={t}
                    changed={changed.has(t.index) && !records.has(t.index) && leads.has(i)}
                    openQuestion={openQ.has(t.index)}
                    questionNo={qNo.get(t.index)}
                    noteLabel={lineLabel.get(t.index)}
                    changeRequest={changeReq.has(t.index)}
                    outcome={outcomes.get(t.index)}
                    decision={ledger.get(t.index)}
                    replaced={records.has(t.index) ? undefined : replaced.get(t.index)}
                    selected={selected === t.index}
                    noted={notes.some((n) => n.line === t.index)}
                    onSelect={() => {
                      // Let the user select text: a click that ends a selection
                      // must not toggle the thread.
                      if ((window.getSelection()?.toString() ?? '').trim()) return;
                      if (doc.status === 'uninitialized') return;
                      setSelected(selected === t.index ? null : t.index);
                    }}
                  />
                  {(selected === t.index || explains.some((x) => x.line === t.index)) &&
                    doc.status !== 'uninitialized' && (
                      <LineThread
                        thread={explains.filter((x) => x.line === t.index)}
                        active={selected === t.index}
                        // A click on the thread itself — the answer you are reading — is a
                        // way back in: the box reopens under it for the follow-up, without
                        // going up to the line to select it again.
                        onActivate={() => setSelected(t.index)}
                        onClose={() => {
                          setExplains((xs) => xs.filter((x) => x.line !== t.index));
                          setSelected(null);
                        }}
                        suggest={openQ.has(t.index)}
                        noteLabel={openQ.has(t.index) ? 'Add answer' : 'Add note'}
                        answerBy={answerBy}
                        onAsk={(q) => ask(t.index, q)}
                        onNote={(text) => {
                          addLineNote(t.index, text);
                          setSelected(null);
                        }}
                      />
                    )}
                </div>
              ))}
            </div>
          )}
        </div>
        {/* The footer collects what the drawer decided — notes on lines, answers to
          questions, decisions on change requests — and sends it in one press. */}
        {/* Editing: the buttons that finish the edit sit where Apply and Approve sit. */}
        {editing && (
          <div className="dr-foot">
            <div className="kx-note-input">
              <span className="kx-changebar-summary">
                {proposed
                  ? 'Drafted by the agent — nothing is saved until you press Save.'
                  : 'Editing by hand.'}
              </span>
              <button
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setDraft(content);
                  setProposed(false);
                  setRawEdit(false);
                }}
              >
                Discard
              </button>
              <button className="btn btn-primary" disabled={busy} onClick={() => saveEdit()}>
                Save
              </button>
            </div>
          </div>
        )}
        {/* The footer stays under the preview too: whole-document Ask, and the
            notes taken on the drawn page, visible where they were taken. */}
        {!editing && doc.status !== 'uninitialized' && (
          <div className="dr-foot">
            {whole && (
              <div className="kx-ask-box">
                <LineThread
                  thread={explains.filter((x) => x.line === WHOLE)}
                  active
                  answerBy={answerBy}
                  placeholder="A question about the whole document, or a note"
                  onAsk={(q) => ask(WHOLE, q, '')}
                  onNote={(text) => {
                    setNotes((ns) => [...ns, { line: null, excerpt: '', text }]);
                    setWhole(false);
                  }}
                  onClose={() => {
                    setExplains((xs) => xs.filter((x) => x.line !== WHOLE));
                    setWhole(false);
                  }}
                />
              </div>
            )}
            {notes.length > 0 || decisions.length > 0 ? (
              <div className="kx-notes">
                <div className="kx-notes-title">Actions</div>
                {/* Each row names what it is and where it came from, and clicking
                  it goes there — the question or request in the list above, or
                  the line in the document. */}
                {notes.map((n, i) => {
                  const isQuestion = isQuestionNote(n);
                  const target =
                    n.line === null ? null : isQuestion ? `kx-q-${n.line}` : `kx-line-${n.line}`;
                  return (
                    <div
                      key={i}
                      className="kx-note"
                      role={target ? 'button' : undefined}
                      tabIndex={target ? 0 : undefined}
                      onClick={() => target && goTo(target)}
                      onKeyDown={(e) => {
                        if (target && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          goTo(target);
                        }
                      }}
                    >
                      <span className="kx-note-exc mono">
                        {isQuestion ? 'question' : 'note'}{' '}
                        {n.line !== null ? lineLabel.get(n.line) : n.excerpt}
                      </span>
                      <span className="kx-note-body">{n.text}</span>
                      {!sent && !writing && (
                        <button
                          className="btn btn-x"
                          title="Take it back"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNotes(notes.filter((_, j) => j !== i));
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
                {doc.outgoing.map((r, i) => {
                  const d = decided[keyOut(r)];
                  if (!d) return null;
                  const target = `kx-out-${i}`;
                  return (
                    <div
                      key={target}
                      className="kx-note"
                      role="button"
                      tabIndex={0}
                      onClick={() => goTo(target)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          goTo(target);
                        }
                      }}
                    >
                      <span className="kx-note-exc mono">outgoing #{i + 1}</span>
                      <span className="kx-note-body">
                        <span className="mono">← {r.target.replace(/\.md$/, '')}</span>{' '}
                        <span className={`kx-decision kx-decision-${d.what}`}>
                          {d.what === 'accept' ? 'accepted' : 'rejected'}
                        </span>
                      </span>
                      {!sent && !writing && (
                        <button
                          className="btn btn-x"
                          title="Take the decision back"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDecided((all) => {
                              const next = { ...all };
                              delete next[keyOut(r)];
                              return next;
                            });
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
                {doc.revisionRequests.map((r, i) => {
                  const d = decided[keyOf(r)];
                  if (!d) return null;
                  const target = `kx-req-${i}`;
                  return (
                    <div
                      key={target}
                      className="kx-note"
                      role="button"
                      tabIndex={0}
                      onClick={() => goTo(target)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          goTo(target);
                        }
                      }}
                    >
                      <span className="kx-note-exc mono">incoming #{i + 1}</span>
                      <span className="kx-note-body">
                        <span className="mono">→ {r.from.replace(/\.md$/, '')}</span>{' '}
                        <span className={`kx-decision kx-decision-${d.what}`}>
                          {d.what === 'accept' ? 'accepted' : 'rejected'}
                        </span>
                        {d.note && ` — ${d.note}`}
                      </span>
                      {!sent && !writing && (
                        <button
                          className="btn btn-x"
                          title="Take the decision back"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDecided((all) => {
                              const next = { ...all };
                              delete next[keyOf(r)];
                              return next;
                            });
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <span className="kx-cmd-hint">
                {actionNeeded
                  ? 'Pick a row above, or click a line of the document — what you decide collects here.'
                  : preview && drawn
                    ? 'Click a section heading to talk about that section — or Ask below about the whole document.'
                    : preview
                      ? 'Copy a prompt and give it to the design AI with this file — or Ask below about the whole document.'
                      : 'Click a line to ask about it or note it — or Ask below about the whole document.'}
              </span>
            )}
            <div className="kx-note-input">
              {placeholders.length > 0 && (
                <button
                  className="btn btn-link-danger"
                  disabled={busy}
                  onClick={() => approve(true)}
                  title="Approve with the template lines still in it"
                >
                  Approve anyway
                </button>
              )}
              {!whole && (
                <button
                  className="btn btn-secondary"
                  title="Ask about the whole document — no line needed"
                  onClick={() => setWhole(true)}
                >
                  <AskIcon /> Ask
                </button>
              )}
              <span className="kx-changebar-summary">{footLine}</span>
              {/* Apply sends what was decided; Approve, in the header, settles the document. */}
              {(actionNeeded || notes.length > 0 || sent || writing || drafting) && (
                <button
                  className="btn btn-primary"
                  disabled={locked || sent || drafting || !canApply}
                  onClick={actionNeeded ? applyAll : requestRevision}
                  title={
                    written
                      ? 'One rewrite carries the answers and the accepted changes together'
                      : 'Accepted requests are drafted into the editor for you to save; rejections are recorded'
                  }
                >
                  {sent || writing || drafting ? 'Writing…' : 'Apply'}
                </button>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </LinkProject.Provider>
  );
}

/** The state word, as the server decided it. Presentation only. */
export function statusOf(doc: DocInfo): { key: string; label: string } {
  if (doc.state === 'writing') return { key: 'writing', label: 'writing…' };
  if (doc.state === 'reading') return { key: 'reading', label: 'reading…' };
  if (doc.state === 'n/a') return { key: 'not-applicable', label: 'n/a' };
  // The agent's verdict, waiting for prime's: the word with a question mark.
  if (doc.naProposed) return { key: 'not-applicable', label: 'n/a?' };
  // Two kinds of waiting read alike in a list: on you, or on the chain.
  if (doc.state === 'waiting' && doc.section === 'needs')
    return { key: 'waiting', label: 'your turn' };
  if (doc.state === 'waiting' && doc.detail === 'queue') return { key: 'waiting', label: 'queued' };
  return { key: doc.state, label: doc.state };
}

export function StatusBadge({ doc }: { doc: DocInfo }) {
  const { key, label } = statusOf(doc);
  return <span className={`kx-status kx-status-${key}`}>{label}</span>;
}

// Which kind of waiting, writing or pausing — the word in brackets before the state.
const DETAIL_TITLE: Record<string, string> = {
  approve: 'Nothing open — approve it',
  review: 'Action Needed items stand on this document',
  queue: 'Waiting its turn to be written',
  request: 'Written only if you ask for it — offered once the analysis is complete',
  recheck: 'Waiting to be read again against an input that moved',
  draft: 'The first draft',
  revision: 'A rewrite of what already stands',
};

/** What is owed on this document, next to the state it is in. A moving input is
    not a debt, so it is not a badge: `recheck` says it in its tooltip, and the
    drawer's band names the input. `queue` and `draft` say nothing the state
    beside them does not — waiting in To do is queued, writing is the first
    draft — so they draw nothing; only `revision` tells a write apart. */
const SILENT_BADGES = new Set(['queue', 'draft']);
export function DocBadges({ doc }: { doc: DocInfo }) {
  return (
    <>
      {doc.detail && !SILENT_BADGES.has(doc.detail) && (
        <span
          className={`kx-badge kx-badge-${doc.detail}`}
          title={
            doc.detail === 'review'
              ? [
                  ...(doc.openQuestions ? ['questions are waiting for you'] : []),
                  ...doc.revisionRequests.map((r) => `${r.from}: ${r.reason}`),
                ].join('\n')
              : doc.detail === 'recheck' && doc.state === 'reading'
                ? 'Being read again now'
                : doc.detail === 'recheck' && doc.dependentOn.length > 0
                  ? `Waiting on ${doc.dependentOn.join(', ')} to settle, then read again`
                  : (DETAIL_TITLE[doc.detail] ?? '')
          }
        >
          {doc.detail === 'request' ? 'on request' : doc.detail}
        </span>
      )}
    </>
  );
}

/**
 * Who reads this document — the inverse of the workflow's `inputs` relation, so
 * no new data. It is the answer to "what happens if I change this": when this
 * one settles, every document here is read against it again. A reader nobody
 * has written yet is greyed; it will read this when its turn comes.
 */
// An unwritten document has no body; say why, and when it comes, instead of an empty panel.
function NotWritten({ doc, docs }: { doc: DocInfo; docs: DocInfo[] }) {
  const unsettled = doc.inputs
    .map((rel) => docs.find((d) => d.rel === rel))
    .filter((d): d is DocInfo => !!d && d.status !== 'approved' && d.status !== 'not-applicable');
  const text =
    doc.state === 'writing'
      ? 'The agent is writing this document now. It opens here when it is done.'
      : doc.rel === 'BRIEF.md'
        ? 'No brief yet. Write .kortext/BRIEF.md in the project folder, then press Start.'
        : doc.optional
          ? 'Written only if you ask for it — the handshake card offers it once the analysis is done.'
          : doc.state === 'paused'
            ? 'The project is paused. This document is written after you press Continue.'
            : unsettled.length > 0
              ? `Not written yet. It is written once ${unsettled.map((d) => d.name).join(', ')} ${unsettled.length > 1 ? 'are' : 'is'} approved.`
              : 'Not written yet. It is next in line.';
  return <div className="kx-doc-empty">{text}</div>;
}

function RelatedDocuments({ doc, docs }: { doc: DocInfo; docs: DocInfo[] }) {
  const readers = docs.filter((d) => d.inputs.includes(doc.rel));
  if (readers.length === 0) return null;
  return (
    <div className="kx-doc-readbar">
      <span className="kx-readbar-head">Related documents</span>
      <span>
        {readers.map((r, i) => (
          <Fragment key={r.rel}>
            {i > 0 && ', '}
            <span
              className={r.status === 'uninitialized' ? 'kx-reader-unwritten mono' : 'mono'}
              title={r.status === 'uninitialized' ? 'not written yet' : `${r.name} reads this one`}
            >
              {r.name}
            </span>
          </Fragment>
        ))}{' '}
        — {readers.length > 1 ? 'these read' : 'this reads'} this document. When it changes,{' '}
        {readers.length > 1 ? 'they are' : 'it is'} read against it again.
      </span>
    </div>
  );
}

/** A row's decision, in one word after its text — where the checkbox used to be. */
function State({ what }: { what: 'answered' | 'accept' | 'deny' }) {
  const word = what === 'answered' ? 'ANSWERED' : what === 'accept' ? 'ACCEPTED' : 'REJECTED';
  return <span className={`kx-req-state kx-decision-${what} mono`}>{word}</span>;
}

/**
 * Everything owed on this document, in one list.
 *
 * Two groups, because they read differently — questions the agent left for
 * prime, and change requests arriving from other documents. The list only
 * selects: click a row and its moves open under it, Get a suggestion · Ask ·
 * Add answer for a question, Ask · Reject · Accept for a request. What prime decides collects in
 * the footer, beside the notes on lines, and goes out in one press from there.
 * One press, because both groups rewrite THIS document and a document is
 * rewritten once.
 */
function ActionNeeded({
  project,
  doc,
  questions,
  explains,
  answerBy,
  onAsk,
  onNote,
  onDecide,
  onDecideOut,
  onCloseThread,
  answered,
  decided,
}: {
  project: Project;
  doc: DocInfo;
  /** × on a question's thread: its questions and answers go. */
  onCloseThread: (line: number) => void;
  /** The bullets under the questions heading, numbered as the body numbers them. */
  questions: Array<{ index: number; no: number; text: string }>;
  explains: Explain[];
  answerBy: string;
  onAsk: (line: number, question: string) => void;
  onNote: (line: number, text: string) => void;
  onDecide: (r: { from: string; reason: string }, what: 'accept' | 'deny', note: string) => void;
  /** Accept or discard what this document asks of another — accepted, the target is rewritten with it. */
  onDecideOut: (
    r: { target: string; reason: string },
    what: 'accept' | 'deny',
    note: string,
  ) => void;
  /** Lines that already carry an answer — their box is ticked. */
  answered: Set<number>;
  /** Requests already decided — their box is ticked. */
  decided: Record<string, Decision>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [chat, setChat] = useState<Array<{ key: string; q: string; a: string | null }>>([]);

  // Ask the document that made the request, in its own voice.
  const askFrom = (r: { from: string; reason: string }, q: string) => {
    const key = keyOf(r);
    const history = chat.filter((c) => c.key === key && c.a).map((c) => ({ q: c.q, a: c.a! }));
    const entry = { key, q, a: null as string | null };
    setChat((cs) => [...cs, entry]);
    const fill = (a: string) => setChat((cs) => cs.map((c) => (c === entry ? { ...c, a } : c)));
    api
      .explainDoc(project.id, r.from, `[asks ${doc.rel}] ${r.reason}`, q, history)
      .then((res) => fill(res.answer))
      .catch((e) => fill(`— ${(e as Error).message}`));
  };

  // Ask this document's own author why it asks another to change.
  const askOwn = (r: { target: string; reason: string }, q: string) => {
    const key = keyOut(r);
    const history = chat.filter((c) => c.key === key && c.a).map((c) => ({ q: c.q, a: c.a! }));
    const entry = { key, q, a: null as string | null };
    setChat((cs) => [...cs, entry]);
    const fill = (a: string) => setChat((cs) => cs.map((c) => (c === entry ? { ...c, a } : c)));
    api
      .explainDoc(project.id, doc.rel, `[asks ${r.target}] ${r.reason}`, q, history)
      .then((res) => fill(res.answer))
      .catch((e) => fill(`— ${(e as Error).message}`));
  };

  const closeChat = (key: string) => {
    setChat((cs) => cs.filter((c) => c.key !== key));
    setOpen(null);
  };

  // A row is selected by clicking it, and the input opens underneath.
  const select = (key: string) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-pressed': open === key,
    onClick: () => {
      if ((window.getSelection()?.toString() ?? '').trim()) return;
      setOpen(open === key ? null : key);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(open === key ? null : key);
      }
    },
  });

  const requests = doc.revisionRequests;
  const outgoing = doc.outgoing;
  if (requests.length === 0 && outgoing.length === 0 && questions.length === 0) return null;
  return (
    <div className="kx-doc-changebar">
      <div className="kx-changebar-title">Action Needed</div>
      <div className="kx-changebar-head">
        Pick a row. What you answer or decide collects at the bottom, and goes into one rewrite when
        you press Apply.
      </div>

      {questions.length > 0 && (
        <>
          <div className="kx-changebar-group">Questions</div>
          <ul className="kx-changebar-list">
            {questions.map((q) => {
              const thread = explains.filter((x) => x.line === q.index);
              const key = `q${q.index}`;
              return (
                <li key={key} id={`kx-q-${q.index}`} className={open === key ? 'kx-req-open' : ''}>
                  <span className="kx-req-text" {...select(key)}>
                    <span className="mono">#{q.no}</span> — <Inline text={q.text} />
                    {answered.has(q.index) && <State what="answered" />}
                  </span>
                  {(thread.length > 0 || open === key) && (
                    <LineThread
                      thread={thread}
                      active={open === key}
                      suggest
                      noteLabel="Add answer"
                      placeholder="Your answer, or a question for the author"
                      onActivate={() => setOpen(key)}
                      onClose={() => {
                        onCloseThread(q.index);
                        setOpen(null);
                      }}
                      answerBy={answerBy}
                      onAsk={(text) => onAsk(q.index, text)}
                      onNote={(text) => {
                        onNote(q.index, text);
                        setOpen(null);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {requests.length > 0 && (
        <>
          <div className="kx-changebar-group">Incoming Requests</div>
          <ul className="kx-changebar-list">
            {requests.map((r, i) => {
              const key = keyOf(r);
              const talk = chat.filter((c) => c.key === key);
              return (
                <li key={key} id={`kx-req-${i}`} className={open === key ? 'kx-req-open' : ''}>
                  <span className="kx-req-text" {...select(key)}>
                    <span className="mono">→ {r.from.replace(/\.md$/, '')}</span> —{' '}
                    <Inline text={r.reason} />
                    {decided[key] && <State what={decided[key].what} />}
                    {r.presumed === 'accept' && !decided[key] && (
                      <span
                        className="kx-req-presumed mono"
                        title="You accepted this where it was asked. Untick it here to change your mind."
                      >
                        ACCEPTED THERE
                      </span>
                    )}
                  </span>
                  {(talk.length > 0 || open === key) && (
                    <LineThread
                      thread={talk.map((c) => ({ line: null, question: c.q, answer: c.a }))}
                      active={open === key}
                      placeholder="Question, or a reason for your decision (optional)"
                      onActivate={() => setOpen(key)}
                      onClose={() => closeChat(key)}
                      answerBy={r.from.replace(/\.md$/, '')}
                      onAsk={(q) => askFrom(r, q)}
                      onNote={() => {}}
                      onDecide={(what, note) => {
                        onDecide(r, what, note);
                        setOpen(null);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <div className="kx-changebar-group">Outgoing Requests</div>
          <ul className="kx-changebar-list">
            {outgoing.map((r, i) => {
              const key = keyOut(r);
              const talk = chat.filter((c) => c.key === key);
              return (
                <li key={key} id={`kx-out-${i}`} className={open === key ? 'kx-req-open' : ''}>
                  <span className="kx-req-text" {...select(key)}>
                    <span className="mono">← {r.target.replace(/\.md$/, '')}</span> —{' '}
                    <Inline text={r.reason} />
                    {decided[key] && <State what={decided[key].what} />}
                  </span>
                  {(talk.length > 0 || open === key) && (
                    <LineThread
                      thread={talk.map((c) => ({ line: null, question: c.q, answer: c.a }))}
                      active={open === key}
                      placeholder="Question about this request"
                      onActivate={() => setOpen(key)}
                      onClose={() => closeChat(key)}
                      answerBy={doc.name}
                      onAsk={(q) => askOwn(r, q)}
                      onNote={() => {}}
                      onDecide={(what, note) => {
                        onDecideOut(r, what, note);
                        setOpen(null);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

// Each prompt whole, as the design AI will get it, with its own Copy.
function PromptList({ prompts }: { prompts: Array<{ title: string; text: string }> }) {
  if (prompts.length === 0)
    return <p className="kx-cmd-hint">No prompts yet — Part 2 holds none in a code block.</p>;
  return (
    <div className="kx-prompts">
      {prompts.map((p, i) => (
        <section key={i} className="kx-prompt">
          <div className="kx-prompt-head">
            <span>{p.title}</span>
            <CopyButton text={p.text} />
          </div>
          <pre className="kx-prompt-text">{p.text}</pre>
        </section>
      ))}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      className="kx-copy"
      title={done ? 'Copied' : 'Copy'}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard
          .writeText(text)
          .then(() => setDone(true))
          .catch(() => {});
      }}
    >
      {done ? (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M13.5 4.5l-7 7-4-4 1.1-1.1L6.5 9.3l5.9-5.9 1.1 1.1z" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path
            d="M5.5 1.5h7a1 1 0 011 1v7h-1.5V3H5.5V1.5zM3 4.5h6.5a1 1 0 011 1v7a1 1 0 01-1 1H3a1 1 0 01-1-1v-7a1 1 0 011-1zm.5 1.5v6h5.5V6H3.5z"
            fill="currentColor"
          />
        </svg>
      )}
      <span className="kx-copy-label">{done ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

const ALERT_LABEL: Record<AlertKind, string> = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
};

// Inline alert icons inherit the alert color.
function AlertIcon({ kind }: { kind: AlertKind }) {
  const d = {
    note: 'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM7.25 7.25h1.5v4h-1.5v-4zM8 4.5a.9.9 0 110 1.8.9.9 0 010-1.8z',
    tip: 'M8 1.5c-2.35 0-4 1.75-4 3.9 0 1.5.8 2.5 1.5 3.3.4.45.6.8.6 1.3v.5h3.8v-.5c0-.5.2-.85.6-1.3.7-.8 1.5-1.8 1.5-3.3 0-2.15-1.65-3.9-4-3.9zM6.1 12h3.8v1.1H6.1V12zm.6 2.1h2.6l-.6.9H7.3l-.6-.9z',
    important:
      'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM7.25 4.5h1.5v4.5h-1.5V4.5zM8 10.2a.9.9 0 110 1.8.9.9 0 010-1.8z',
    warning:
      'M8 1.6a.9.9 0 01.78.45l6 10.35A.9.9 0 0114 13.8H2a.9.9 0 01-.78-1.4l6-10.35A.9.9 0 018 1.6zm-.75 4.15v4h1.5v-4h-1.5zM8 10.9a.9.9 0 100 1.8.9.9 0 000-1.8z',
    caution:
      'M5.2 1.5h5.6L14.5 5.2v5.6L10.8 14.5H5.2L1.5 10.8V5.2L5.2 1.5zM7.25 4.5v4.5h1.5V4.5h-1.5zM8 10.2a.9.9 0 110 1.8.9.9 0 010-1.8z',
  }[kind];
  return (
    <svg className="kx-alert-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

function DocBlock({
  token,
  selected,
  noted,
  openQuestion,
  changeRequest,
  outcome,
  replaced,
  decision,
  questionNo,
  noteLabel,
  changed,
  onSelect,
}: {
  token: MdToken;
  selected: boolean;
  noted: boolean;
  openQuestion?: boolean;
  changeRequest?: boolean;
  /** A change request's status word, in place of its box. */
  outcome?: Outcome;
  /** What this block replaced, when it changed since the last write. */
  replaced?: MdToken[];
  /** A line of the Decisions ledger; the string is the reason, folded in. */
  decision?: string;
  questionNo?: number;
  noteLabel?: string;
  changed?: boolean;
  onSelect: () => void;
}) {
  const [showOld, setShowOld] = useState(false);
  const activation = {
    role: 'button',
    tabIndex: 0,
    'aria-pressed': selected,
    onClick: onSelect,
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        onSelect();
      }
    },
  };
  if (token.kind === 'blank') return <div className="kx-blank" />;
  if (token.kind === 'rule') return <hr className="kx-rule" />;
  const cls = `kx-block kx-${token.kind}${selected ? ' selected' : ''}${noted ? ' noted' : ''}${openQuestion ? ' open-q' : ''}${changeRequest ? ' req-q' : ''}${questionNo ? ' kx-numbered' : ''}${changed ? ' kx-changed' : ''}${decision !== undefined ? ' kx-decision-request' : ''}`;
  if (token.kind === 'table' && token.table) {
    return (
      <div className={cls} {...activation}>
        <MdTable header={token.table.header} rows={token.table.rows} />
      </div>
    );
  }
  if (token.kind === 'alert' && token.alert) {
    return (
      <div className={`${cls} kx-alert kx-alert-${token.alert}`} {...activation}>
        <div className="kx-alert-head">
          <AlertIcon kind={token.alert} />
          {ALERT_LABEL[token.alert]}
        </div>
        <div className="kx-alert-body">
          <AnswerText text={token.text} />
        </div>
      </div>
    );
  }
  if (token.kind === 'code') {
    if (token.lang === 'mermaid') {
      return (
        <div className={`${cls} kx-mermaid`} {...activation}>
          <Mermaid code={token.text} />
        </div>
      );
    }
    return (
      <div className={`${cls} kx-codewrap`} {...activation}>
        <CopyButton text={token.text} />
        <pre>
          {highlight(token.text, token.lang).map((t, i) =>
            t.kind ? (
              <span key={i} className={`hl-${t.kind}`}>
                {t.text}
              </span>
            ) : (
              <Fragment key={i}>{t.text}</Fragment>
            ),
          )}
        </pre>
      </div>
    );
  }
  // Render checklist markers as read-only checkbox states.
  const task = token.kind === 'bullet' ? token.text.match(/^\[([ xX])\]\s*(.*)$/s) : null;
  // The number is a label beside the text, so it takes the meta size and family.
  const ordered = token.kind === 'ordered' ? token.text.match(/^(\d+[.)])\s*(.*)$/s) : null;
  return (
    <div
      className={`${cls}${task || outcome ? ' kx-task' : ''}`}
      style={token.depth ? { marginLeft: token.depth * 18 } : undefined}
      {...activation}
    >
      {questionNo ? <span className="kx-qno mono">#{questionNo}</span> : null}
      {outcome ? (
        <>
          <span
            className={`kx-outcome kx-outcome-${outcome.state} mono`}
            title={outcome.said || 'Not decided yet — it is decided in the document it names'}
          >
            {outcome.state}
          </span>
          <span className="kx-task-text">
            <Body text={task ? (task[2] ?? '') : token.text} />
          </span>
        </>
      ) : task ? (
        <>
          <input
            type="checkbox"
            className="kx-task-box"
            checked={task[1] !== ' '}
            readOnly
            tabIndex={-1}
            aria-label={task[1] !== ' ' ? 'done' : 'not done'}
          />
          <span className="kx-task-text">
            <Body text={task[2] ?? ''} />
          </span>
        </>
      ) : ordered ? (
        <>
          <span className="kx-ol-n mono">{ordered[1]}</span>
          <span>
            <Body text={ordered[2] ?? ''} />
          </span>
        </>
      ) : (
        <Body text={token.text} />
      )}
      {/* A changed block wears a "changed" tag at the end of its sentence rather
          than a colour. Press it and what the text replaced unfolds beneath,
          faded; press again to fold it. A block that replaced nothing is simply
          new, and a quiet tag says so — once per run of new blocks. */}
      {changed &&
        (replaced ? (
          <button
            className="kx-removed-toggle mono"
            onClick={(e) => {
              e.stopPropagation();
              setShowOld(!showOld);
            }}
            title={showOld ? 'Hide what this replaced' : 'Show what this replaced'}
            aria-expanded={showOld}
          >
            CHANGED {showOld ? '▴' : '▾'}
          </button>
        ) : (
          <span className="kx-new-mark mono" title="New since the last write">
            NEW
          </span>
        ))}
      {/* The note waiting in the footer, named as it is named there. */}
      {noteLabel && !questionNo && <span className="kx-note-tag mono">NOTE {noteLabel}</span>}
      {decision !== undefined && decision !== '' && (
        <div className="kx-decision-why">
          <span className="kx-decision-why-label">Reason:</span> {decision}
        </div>
      )}
      {showOld && replaced && (
        <div className="kx-removed-body">
          {replaced.map((t, i) => (
            <div key={i}>
              <Body text={t.text} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A block's words. A line the agent marked `**Suggestion —**` is its proposal,
 * not something it found; a tag says so in place of the bold prefix, so the
 * two never read alike.
 */
function Body({ text }: { text: string }) {
  const m = text.match(/^\*\*Suggestion\s*[—–-]\*\*\s*/);
  if (!m) return <Inline text={text} />;
  return (
    <>
      <Inline text={text.slice(m[0].length)} />
      <span
        className="kx-sugg-tag mono"
        title="The author proposes this; it was not found in the inputs. Approving the document accepts it."
      >
        SUGGESTION
      </span>
    </>
  );
}

// Lazy-load Mermaid for diagrams; fall back to source code when rendering fails.
let mermaidId = 0;
function Mermaid({ code }: { code: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSvg(null);
    setFailed(null);
    const id = `kx-mmd-${mermaidId++}`;
    import('mermaid')
      .then(async ({ default: mermaid }) => {
        // Treat agent-written diagram text as untrusted. Require strict sanitization
        // before inserting the generated SVG into the DOM. A failed diagram must not
        // draw Mermaid's own error picture at the foot of the page.
        mermaid.initialize({
          startOnLoad: false,
          theme: 'neutral',
          securityLevel: 'strict',
          suppressErrorRendering: true,
        });
        const { svg } = await mermaid.render(id, mermaidSafe(code));
        if (alive) setSvg(svg);
      })
      .catch((e: unknown) => {
        // render() works in a scratch element it leaves behind when it throws.
        document.getElementById(`d${id}`)?.remove();
        document.getElementById(id)?.remove();
        if (alive) setFailed(String((e as Error)?.message ?? e).split('\n')[0] || 'cannot draw');
      });
    return () => {
      alive = false;
    };
  }, [code]);

  if (failed)
    return (
      <>
        <pre className="kx-code mono">{code}</pre>
        <span className="kx-cmd-hint">The diagram could not be drawn — {failed}</span>
      </>
    );
  if (!svg) return <span className="kx-cmd-hint">rendering diagram…</span>;
  return <div className="kx-mermaid-svg" dangerouslySetInnerHTML={{ __html: svg }} />;
}

// Use line-based LCS to mark changes in the complete proposed document.
/** Longest common subsequence over anything with a comparable key. */
function lcsDiff<T>(x: T[], y: T[], key: (t: T) => string): { sign: ' ' | '-' | '+'; item: T }[] {
  const kx = x.map(key);
  const ky = y.map(key);
  const n = x.length;
  const m = y.length;
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] =
        kx[i] === ky[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: { sign: ' ' | '-' | '+'; item: T }[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (kx[i] === ky[j]) {
      out.push({ sign: ' ', item: x[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ sign: '-', item: x[i]! });
      i++;
    } else {
      out.push({ sign: '+', item: y[j]! });
      j++;
    }
  }
  while (i < n) out.push({ sign: '-', item: x[i++]! });
  while (j < m) out.push({ sign: '+', item: y[j++]! });
  return out;
}

function lineDiff(a: string, b: string): { sign: ' ' | '-' | '+'; text: string }[] {
  return lcsDiff(a.split('\n'), b.split('\n'), (t) => t).map((d) => ({
    sign: d.sign,
    text: d.item,
  }));
}

// Show the full proposal with diff markers; switch to a textarea for manual edits.
function ProposalDiff({
  before,
  after,
  onEdit,
}: {
  before: string;
  after: string;
  onEdit: () => void;
}) {
  const lines = useMemo(() => lineDiff(before, after), [before, after]);
  const changed = lines.filter((l) => l.sign !== ' ' && l.text.trim() !== '').length;
  return (
    <>
      <div className="kx-diff-bar">
        <span className="kx-cmd-hint">
          {changed === 0
            ? 'The draft matches the document — nothing changed.'
            : `${changed} line${changed === 1 ? '' : 's'} changed`}
        </span>
        <button className="btn btn-secondary" onClick={onEdit}>
          Edit text
        </button>
      </div>
      <div className="kx-diff mono" onDoubleClick={onEdit}>
        {lines.map((l, i) => (
          <div
            key={i}
            className={
              l.sign === '+' ? 'kx-diff-add' : l.sign === '-' ? 'kx-diff-del' : 'kx-diff-same'
            }
          >
            <span className="kx-diff-sign">{l.sign === ' ' ? '' : l.sign}</span>
            {l.text}
          </div>
        ))}
      </div>
    </>
  );
}

// Backticks and $math$ inside a bold span aren't caught by parseInline (its
// regex is flat), so bold values get one more code-and-math pass here.
function CodeBits({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\$\S(?:[^$]*?\S)?\$)/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 0 ? (
          p
        ) : p.startsWith('`') ? (
          <code key={i}>{p.slice(1, -1)}</code>
        ) : (
          <span key={i} className="kx-math">
            {deTex(p.slice(1, -1))}
          </span>
        ),
      )}
    </>
  );
}

// The header is uppercased in CSS, which follows the element's lang: under the
// page's "en", Turkish "İhtiyaç" becomes "İHTIYAÇ". A header row with Turkish
// letters in it is tr. Only the header row: a Turkish document keeps English
// headers ("Service", "Region"), which tr would turn into "SERVİCE".
// ponytail: letter sniff; "Fiyat | Limit" has none and still reads as en.
function MdTable({ header, rows }: { header: string[]; rows: string[][] }) {
  return (
    <table>
      <thead lang={/[çğıöşüİĞŞ]/i.test(header.join(' ')) ? 'tr' : undefined}>
        <tr>
          {header.map((h, i) => (
            <th key={i}>
              <Inline text={h} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>
                <Inline text={c} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Parse inline Markdown in answers; pre-wrap preserves their line breaks.
// A `|` block with a separator row under its first line is a table.
function AnswerText({ text }: { text: string }) {
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let afterTable = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const next = lines[i + 1];
    if (line.trim().startsWith('|') && next?.trim().startsWith('|') && isSeparatorRow(next)) {
      let end = i + 2;
      while (lines[end]?.trim().startsWith('|')) end++;
      out.push(
        <div key={i} className="kx-table kx-answer-table">
          <MdTable header={tableCells(line)} rows={lines.slice(i + 2, end).map(tableCells)} />
        </div>,
      );
      i = end - 1;
      afterTable = true;
      continue;
    }
    out.push(
      <Fragment key={i}>
        {i > 0 && !afterTable && '\n'}
        <Inline text={line} />
      </Fragment>,
    );
    afterTable = false;
  }
  return <>{out}</>;
}

// Links open in a new tab, never over the panel. A file of the project — a
// file:// link under its folder, or a relative path — is served by the
// project's files route: the panel cannot follow file:// itself.
const LinkProject = createContext<Project | null>(null);

function linkTarget(href: string, project: Project | null): string | null {
  if (/^https?:\/\//i.test(href)) return href;
  if (!project) return null;
  let path = href;
  if (/^file:\/\//i.test(href)) {
    try {
      path = decodeURIComponent(href.replace(/^file:\/\//i, ''));
    } catch {
      return null;
    }
    const root = project.repo_path.replace(/\/$/, '') + '/';
    if (!path.startsWith(root)) return null;
    path = path.slice(root.length);
  } else if (/^[a-z][\w+.-]*:|^#|^\//i.test(href)) return null;
  const enc = path.split('/').map(encodeURIComponent).join('/');
  return `/api/projects/${project.id}/files/${enc}`;
}

function Inline({ text }: { text: string }) {
  const project = useContext(LinkProject);
  return (
    <>
      {parseInline(text).map((s, i) => (
        <Fragment key={i}>
          {s.type === 'link' ? (
            (() => {
              const to = linkTarget(s.href, project);
              return to ? (
                <a href={to} target="_blank" rel="noopener noreferrer" title={s.href}>
                  <CodeBits text={s.value} />
                </a>
              ) : (
                <span title={s.href}>
                  <CodeBits text={s.value} />
                </span>
              );
            })()
          ) : s.type === 'bold' ? (
            <strong>
              <CodeBits text={s.value} />
            </strong>
          ) : s.type === 'italic' ? (
            <em>
              <CodeBits text={s.value} />
            </em>
          ) : s.type === 'code' ? (
            <code>{s.value}</code>
          ) : s.type === 'math' ? (
            <span className="kx-math">{s.value}</span>
          ) : (
            s.value
          )}
        </Fragment>
      ))}
    </>
  );
}

// lucide message-circle and lightbulb (ISC): asking is marked by its icon, so
// it never reads as one of the decisions on the other side of the box.
function AskIcon() {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  );
}
function SuggestIcon() {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}

// lucide check and x (ISC).
function AcceptIcon() {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
function RejectIcon() {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

/** What Get a suggestion asks; the thread shows the button's name instead. */
const SUGGEST_PROMPT = "What do you suggest? Answer in the document's language.";

// Show inline Q&A and revision notes below the selected block.
function LineThread({
  thread,
  active,
  answerBy,
  onAsk,
  onNote,
  onDecide,
  suggest,
  onActivate,
  onClose,
  verbs = ['Accept', 'Reject'],
  noteLabel = 'Add note',
  placeholder,
}: {
  thread: Explain[];
  active: boolean;
  answerBy: string;
  onAsk: (q: string) => void;
  onNote: (text: string) => void;
  /**
   * A change request is decided, not annotated: with this set the buttons are
   * Ask · Accept · Deny, and whatever is in the box rides along as the note.
   */
  onDecide?: (what: 'accept' | 'deny', note: string) => void;
  /** Offer "What do you suggest?" — on a question or a request, where the author
   * has something to decide; a plain line of the document has nothing to suggest. */
  suggest?: boolean;
  /** The thread was clicked while its box was closed: reopen it for a follow-up. */
  onActivate?: () => void;
  /** × on the thread: the questions and answers go, the line stands as it was. */
  onClose?: () => void;
  /** The two decision words — Accept · Reject, for a request in either direction. */
  verbs?: [string, string];
  /** What the primary button calls the text: Add answer on a question, Add note on a line. */
  noteLabel?: string;
  /** Says what the box takes on this kind of row. */
  placeholder?: string;
}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const waiting = thread.some((x) => x.answer === null);
  // Scroll newly opened threads into view, including those near the drawer bottom.
  useEffect(() => {
    if (active) box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active]);
  const send = (kind: 'ask' | 'note') => {
    const t = text.trim();
    if (!t) return;
    setText('');
    if (kind === 'ask') onAsk(t);
    else onNote(t);
  };
  return (
    <div
      className="kx-thread"
      onClick={(e) => {
        // Buttons in the thread do their own thing; a click on the words reopens the box.
        if (active || !onActivate) return;
        if ((e.target as HTMLElement).closest('button, textarea, a')) return;
        onActivate();
      }}
    >
      {thread.length > 0 && onClose && (
        <button
          className="btn btn-x kx-thread-x"
          title="Close — the questions and answers go, the line stays as it is"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          ×
        </button>
      )}
      {thread.map((x, i) => (
        <div key={i} className="kx-explain">
          <span className="kx-explain-who mono">prime</span>
          <span className="kx-explain-q">
            {x.question === SUGGEST_PROMPT ? 'Get a suggestion' : x.question}
          </span>
          <span className="kx-explain-who mono">{answerBy}</span>
          <span className={`kx-explain-a${x.answer === null ? ' kx-running' : ''}`}>
            {x.answer === null ? 'writing an answer…' : <AnswerText text={x.answer} />}
          </span>
          {/* On a question or a line the answer goes straight down, as if typed
              and sent with the row's own button. A request still needs Accept or
              Reject, so there the answer goes into the box and rides along as the note. */}
          {x.answer !== null && (
            <button
              type="button"
              className="btn btn-secondary kx-explain-take"
              title={
                onDecide
                  ? 'Put this answer in the box, to send with Accept or Reject'
                  : `${noteLabel} with this text`
              }
              onClick={() => {
                if (onDecide) {
                  setText(x.answer ?? '');
                  onActivate?.();
                } else onNote(x.answer ?? '');
              }}
            >
              {/* lucide corner-down-left (ISC): the answer goes down */}
              <svg
                className="ic"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 4v7a4 4 0 0 1-4 4H4" />
                <path d="m9 10-5 5 5 5" />
              </svg>
              Use this
            </button>
          )}
        </div>
      ))}
      {(active || waiting) && (
        <div className="kx-thread-input" ref={box}>
          <textarea
            className="kx-input kx-thread-text"
            aria-label="Question or note"
            autoFocus={active}
            rows={1}
            // Enter is a new line everywhere; only a button sends.
            placeholder={
              placeholder ??
              (thread.length > 0 ? 'Follow-up question, or a note' : 'Question, or a note')
            }
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {/* Asking on the left, deciding on the right — the same corners in every box. */}
          <div className="kx-thread-actions">
            <button
              className="btn btn-secondary"
              disabled={!text.trim()}
              onClick={() => send('ask')}
            >
              <AskIcon />
              Ask
            </button>
            {suggest && (
              <button
                className="btn btn-secondary"
                disabled={waiting}
                title="Ask the author what it would suggest"
                onClick={() => onAsk(SUGGEST_PROMPT)}
              >
                <SuggestIcon />
                Get a suggestion
              </button>
            )}
            <span className="kx-thread-gap" />
            {onDecide ? (
              <>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    onDecide('deny', text.trim());
                    setText('');
                  }}
                >
                  <RejectIcon />
                  {verbs[1]}
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    onDecide('accept', text.trim());
                    setText('');
                  }}
                >
                  <AcceptIcon />
                  {verbs[0]}
                </button>
              </>
            ) : (
              <button
                className="btn btn-primary"
                disabled={!text.trim()}
                onClick={() => send('note')}
              >
                {noteLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function mergeWrappedLines(tokens: MdToken[]): MdToken[] {
  const out: MdToken[] = [];
  for (const t of tokens) {
    const prev = out[out.length - 1];
    // Merge indented continuation lines into the preceding list item.
    if (
      prev &&
      (prev.kind === 'bullet' || prev.kind === 'ordered') &&
      t.kind === 'para' &&
      /^\s/.test(t.text) &&
      t.text.trim() !== ''
    ) {
      prev.text = `${prev.text} ${t.text.trim()}`;
      continue;
    }
    if (
      prev &&
      (t.kind === 'para' || t.kind === 'quote') &&
      prev.kind === t.kind &&
      prev.text !== '' &&
      t.text !== '' &&
      // A new list marker starts a separate item rather than continuing the previous one.
      !/^\s*([-*+]|\d+[.)]) /.test(t.text)
    ) {
      prev.text = `${prev.text} ${t.text}`;
      continue;
    }
    out.push({ ...t });
  }
  return out;
}

function stripFrontmatter(md: string): string {
  if (!md.startsWith('---')) return md;
  const end = md.indexOf('\n---', 3);
  return end === -1 ? md : md.slice(end + 4).replace(/^\n+/, '');
}
