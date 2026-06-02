import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type TimerMode = "focus" | "break";
type TimerStatus = "idle" | "running" | "paused";

const initialState: PersistedState = {
  todos: [],
  selectedTodoId: null,
  settings: {
    focusMinutes: 25,
    breakMinutes: 5,
    alwaysOnTop: true,
    soundEnabled: true,
    restoreLastPosition: true,
    miniMode: false
  },
  windowBounds: {
    width: 280,
    height: 360
  }
};

function secondsFor(mode: TimerMode, settings: Settings) {
  return (mode === "focus" ? settings.focusMinutes : settings.breakMinutes) * 60;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const restSeconds = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${restSeconds}`;
}

function makeTodo(text: string): Todo {
  return {
    id: crypto.randomUUID(),
    text,
    completed: false,
    createdAt: Date.now()
  };
}

function playBeep() {
  const audioContext = new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();

  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.22, audioContext.currentTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.42);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.45);
}

function App() {
  const [state, setState] = useState<PersistedState>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<TimerMode>("focus");
  const [status, setStatus] = useState<TimerStatus>("idle");
  const [remaining, setRemaining] = useState(secondsFor("focus", initialState.settings));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const selectedTodo = useMemo(
    () => state.todos.find((todo) => todo.id === state.selectedTodoId) ?? null,
    [state.selectedTodoId, state.todos]
  );

  const activeText = selectedTodo?.text || "집중할 일을 선택하세요";
  const sortedTodos = useMemo(
    () => [...state.todos].sort((a, b) => Number(a.completed) - Number(b.completed) || b.createdAt - a.createdAt),
    [state.todos]
  );

  useEffect(() => {
    window.pomo.loadState().then((savedState) => {
      setState(savedState);
      setMode("focus");
      setRemaining(secondsFor("focus", savedState.settings));
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) {
      return;
    }

    void window.pomo.saveState(state);
  }, [loaded, state]);

  useEffect(() => {
    if (status !== "running") {
      return;
    }

    const id = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);

    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    if (remaining > 0 || status !== "running") {
      return;
    }

    if (state.settings.soundEnabled) {
      playBeep();
    }

    if (mode === "focus") {
      void window.pomo.notify("집중 시간이 끝났습니다.", "5분 쉬어가세요.");
      setMode("break");
      setRemaining(secondsFor("break", state.settings));
      setStatus("running");
    } else {
      void window.pomo.notify("휴식이 끝났습니다.", "다시 집중을 시작하세요.");
      setMode("focus");
      setRemaining(secondsFor("focus", state.settings));
      setStatus("idle");
    }
  }, [mode, remaining, state.settings, status]);

  useEffect(() => {
    if (status === "idle") {
      setRemaining(secondsFor(mode, state.settings));
    }
  }, [mode, state.settings, status]);

  function updateSettings(nextSettings: Partial<Settings>) {
    setState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        ...nextSettings
      }
    }));
  }

  function addTodo() {
    const text = input.trim();
    if (!text) {
      return;
    }

    const todo = makeTodo(text);
    setState((current) => ({
      ...current,
      todos: [todo, ...current.todos],
      selectedTodoId: current.selectedTodoId ?? todo.id
    }));
    setInput("");
  }

  function toggleTodo(id: string) {
    setState((current) => ({
      ...current,
      todos: current.todos.map((todo) => (todo.id === id ? { ...todo, completed: !todo.completed } : todo))
    }));
  }

  function deleteTodo(id: string) {
    setState((current) => ({
      ...current,
      todos: current.todos.filter((todo) => todo.id !== id),
      selectedTodoId: current.selectedTodoId === id ? null : current.selectedTodoId
    }));
  }

  function selectTodo(id: string) {
    setState((current) => ({
      ...current,
      selectedTodoId: id
    }));
  }

  function startEditing(todo: Todo) {
    setEditingTodoId(todo.id);
    setEditingText(todo.text);
  }

  function finishEditing() {
    if (!editingTodoId) {
      return;
    }

    const nextText = editingText.trim();
    if (!nextText) {
      setEditingTodoId(null);
      return;
    }

    setState((current) => ({
      ...current,
      todos: current.todos.map((todo) => (todo.id === editingTodoId ? { ...todo, text: nextText } : todo))
    }));
    setEditingTodoId(null);
    setEditingText("");
  }

  async function togglePin() {
    const next = !state.settings.alwaysOnTop;
    await window.pomo.setAlwaysOnTop(next);
    updateSettings({ alwaysOnTop: next });
  }

  async function toggleMiniMode() {
    const next = !state.settings.miniMode;
    await window.pomo.setMiniMode(next);
    updateSettings({ miniMode: next });
  }

  function resetTimer() {
    setStatus("idle");
    setMode("focus");
    setRemaining(secondsFor("focus", state.settings));
  }

  if (!loaded) {
    return <div className="loading">PomoTodo</div>;
  }

  if (state.settings.miniMode) {
    return (
      <main className="app app-mini">
        <header className="titlebar">
          <div className="titlebar-title mini-task">{activeText}</div>
          <div className="window-actions">
            <button className="icon-button" title="기본 모드" onClick={toggleMiniMode}>▣</button>
            <button className="icon-button" title="닫기" onClick={() => void window.pomo.close()}>×</button>
          </div>
        </header>
        <section className="mini-body">
          <strong>{formatTime(remaining)}</strong>
          <button className="control-button" onClick={() => setStatus(status === "running" ? "paused" : "running")}>
            {status === "running" ? "Ⅱ" : "▶"}
          </button>
          <button className="control-button" onClick={resetTimer}>↻</button>
        </section>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="titlebar">
        <div className="titlebar-title">PomoTodo</div>
        <div className="window-actions">
          <button className={`icon-button ${state.settings.alwaysOnTop ? "active" : ""}`} title="항상 위에 고정" onClick={togglePin}>
            ⌖
          </button>
          <button className="icon-button" title="미니 모드" onClick={toggleMiniMode}>▣</button>
          <button className="icon-button" title="설정" onClick={() => setSettingsOpen((value) => !value)}>⚙</button>
          <button className="icon-button" title="최소화" onClick={() => void window.pomo.minimize()}>－</button>
          <button className="icon-button danger" title="닫기" onClick={() => void window.pomo.close()}>×</button>
        </div>
      </header>

      <section className="current-task">
        <span>현재 작업</span>
        <strong>{activeText}</strong>
      </section>

      <section className={`timer-panel ${mode}`}>
        <div className="timer-status">{mode === "focus" ? "집중" : "휴식"} · {status === "running" ? "진행 중" : status === "paused" ? "일시정지" : "대기 중"}</div>
        <div className="timer-text">{formatTime(remaining)}</div>
        <div className="timer-actions">
          <button className="primary-button" onClick={() => setStatus("running")}>시작</button>
          <button className="secondary-button" onClick={() => setStatus("paused")}>일시정지</button>
          <button className="secondary-button" onClick={resetTimer}>리셋</button>
        </div>
      </section>

      {settingsOpen ? (
        <section className="settings-panel">
          <label>
            집중 시간
            <input type="number" min="1" max="180" value={state.settings.focusMinutes} onChange={(event) => updateSettings({ focusMinutes: Number(event.target.value) || 25 })} />
          </label>
          <label>
            휴식 시간
            <input type="number" min="1" max="60" value={state.settings.breakMinutes} onChange={(event) => updateSettings({ breakMinutes: Number(event.target.value) || 5 })} />
          </label>
          <label className="check-row">
            <input type="checkbox" checked={state.settings.soundEnabled} onChange={(event) => updateSettings({ soundEnabled: event.target.checked })} />
            알림음
          </label>
          <label className="check-row">
            <input type="checkbox" checked={state.settings.restoreLastPosition} onChange={(event) => updateSettings({ restoreLastPosition: event.target.checked })} />
            마지막 위치에서 열기
          </label>
        </section>
      ) : null}

      <section className="todo-panel">
        <div className="section-title">오늘 할 일</div>
        <form
          className="todo-input"
          onSubmit={(event) => {
            event.preventDefault();
            addTodo();
          }}
        >
          <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="+ 할 일 입력하기" />
        </form>
        <div className="todo-list">
          {sortedTodos.length === 0 ? <p className="empty">오늘 집중할 일을 적어보세요.</p> : null}
          {sortedTodos.map((todo) => (
            <div className={`todo-item ${todo.completed ? "completed" : ""} ${todo.id === state.selectedTodoId ? "selected" : ""}`} key={todo.id}>
              <input type="checkbox" checked={todo.completed} onChange={() => toggleTodo(todo.id)} aria-label="완료" />
              {editingTodoId === todo.id ? (
                <input
                  className="todo-edit-input"
                  autoFocus
                  value={editingText}
                  onBlur={finishEditing}
                  onChange={(event) => setEditingText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      finishEditing();
                    }
                    if (event.key === "Escape") {
                      setEditingTodoId(null);
                    }
                  }}
                />
              ) : (
                <button className="todo-text" onClick={() => selectTodo(todo.id)} onDoubleClick={() => startEditing(todo)}>
                  {todo.text}
                </button>
              )}
              <button className="delete-button" title="삭제" onClick={() => deleteTodo(todo.id)}>×</button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
