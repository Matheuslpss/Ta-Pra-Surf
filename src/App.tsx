import { useEffect, useRef, useState } from 'react';
import { BEACHES } from './data/beaches';
import { getBoard, isBoardId } from './data/boards';
import { navigate, PATHS, useRoute } from './lib/router';
import { Link } from './components/layout/Link';
import { DEFAULT_EXPERIENCE, DEFAULT_FREQUENCY, EXPERIENCES, FREQUENCIES } from './config/profile';
import { useArea } from './hooks/useArea';
import { useMarineData } from './hooks/useMarineData';
import { prefersReducedMotion } from './hooks/useMediaQuery';
import { recommend } from './lib/recommend';
import { Intro } from './components/intro/Intro';
import { Ticker } from './components/layout/Ticker';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { HEIGHT_RANGE, Hero, type ProfileInputs, WEIGHT_RANGE } from './components/hero/Hero';
import { BoardsLineup } from './components/boards/BoardsLineup';
import { SeaPanel } from './components/panel/SeaPanel';

const PROFILE_KEY = 'taprasurf:perfil:v1';

const DEFAULT_PROFILE: ProfileInputs = {
  experience: DEFAULT_EXPERIENCE,
  frequency: DEFAULT_FREQUENCY,
  height: String(HEIGHT_RANGE.fallback),
  weight: String(WEIGHT_RANGE.fallback),
  beachId: '', // empty = first beach of the area
};

/** Answers saved on the device (only if they're from a valid version). */
function loadProfile(): ProfileInputs {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as Partial<ProfileInputs> | null;
    if (!saved) return DEFAULT_PROFILE;
    return {
      ...DEFAULT_PROFILE,
      ...saved,
      experience: EXPERIENCES.some((e) => e.id === saved.experience) ? saved.experience! : DEFAULT_EXPERIENCE,
      frequency: FREQUENCIES.some((f) => f.id === saved.frequency) ? saved.frequency! : DEFAULT_FREQUENCY,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

/**
 * While the user is typing ("1", "17"...) the value is out of range.
 * In that case we keep using the last valid value so nothing jumps around.
 */
function useStableNumber(raw: string, range: { min: number; max: number; fallback: number }): number {
  const last = useRef(range.fallback);
  const n = Number(raw);
  if (raw !== '' && Number.isFinite(n) && n >= range.min && n <= range.max) last.current = n;
  return last.current;
}

export default function App() {
  // No intro at all for people who asked for reduced motion.
  const [introOpen, setIntroOpen] = useState(() => !prefersReducedMotion());

  // changes when the intro ends → remounts the content with the enter animation
  const [enterKey, setEnterKey] = useState(0);
  const [inputs, setInputs] = useState<ProfileInputs>(loadProfile);

  // save the answers for the next visit
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(inputs));
    } catch {
      // no storage, no problem
    }
  }, [inputs]);

  const heightCm = useStableNumber(inputs.height, HEIGHT_RANGE);
  const weightKg = useStableNumber(inputs.weight, WEIGHT_RANGE);

  // panel area (Maceió, geolocation or search) and its beaches
  const areaState = useArea();
  const beaches = areaState.beaches;
  const marine = useMarineData(beaches);
  const recommendation = recommend(inputs.experience, inputs.frequency, weightKg);

  // if the chosen beach isn't in the current area, use the first one
  const beach = beaches.find((b) => b.id === inputs.beachId) ?? beaches[0];
  const pickBeach = (beachId: string) => setInputs((prev) => ({ ...prev, beachId }));
  const conditions = marine.data?.[beach.id] ?? null;

  // current page from the URL
  const route = useRoute();
  const detailId = route.page === 'mar' ? route.beachId : null;

  // direct link to a beach outside the current area: move the area to it
  useEffect(() => {
    if (!detailId || beaches.some((b) => b.id === detailId)) return;
    const target = BEACHES.find((b) => b.id === detailId);
    if (!target) {
      navigate(PATHS.mar, { replace: true }); // unknown beach: back to the panel
      return;
    }
    areaState.setArea({ label: `${target.city}/${target.state}`, lat: target.lat, lon: target.lon, source: 'search' });
    pickBeach(target.id);
    // only when the URL changes (areaState and pickBeach are new every render)
  }, [detailId]);

  // tab title for each page
  useEffect(() => {
    const names: Record<string, string> = {
      mar: 'Painel do mar',
      pranchas: 'Você vs. as pranchas',
      'minha-prancha': 'Minha prancha ideal',
      'nao-achou': 'Página não encontrada',
    };

    const detail = detailId ? BEACHES.find((b) => b.id === detailId) : null;
    const board =
      route.page === 'pranchas' && route.boardId && isBoardId(route.boardId) ? getBoard(route.boardId) : null;
    document.title = `${detail ? detail.name : board ? board.name : names[route.page]} · TÁ PRA SURF.`;
  }, [route, detailId]);

  const openDetail = (id: string | null) => navigate(id ? PATHS.praia(id) : PATHS.mar, { keepScroll: true });

  const handleIntroDone = () => {
    setIntroOpen(false);
    setEnterKey((k) => k + 1);
  };

  const replayIntro = () => {
    window.scrollTo({ top: 0 });
    setIntroOpen(true);
  };

  return (
    <>
      {/* the intro stays on screen while the sea data loads */}
      {introOpen && <Intro ready={!marine.loading} onDone={handleIntroDone} />}

      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>

      {/* inert: while the intro is open nothing here gets focus or clicks */}
      <div id="top" key={enterKey} className={enterKey > 0 ? 'content-enter' : undefined} inert={introOpen}>
        <Ticker beaches={beaches} data={marine.data} error={marine.error} />
        <Header route={route} />
        <main id="conteudo">
          <h1 className="sr-only">Tá pra surf: o mar agora e a prancha ideal pra quem tá começando</h1>
          {/* one page at a time, picked by the URL */}
          {route.page === 'mar' && (
            <SeaPanel
              beaches={beaches}
              data={marine.data}
              level={recommendation.level}
              selectedBeachId={beach.id}
              loading={marine.loading}
              refreshing={marine.refreshing}
              error={marine.error}
              fetchedAt={marine.fetchedAt}
              onRetry={marine.retry}
              areaState={areaState}
              onPickBeach={pickBeach}
              detailId={detailId}
              onDetailChange={openDetail}
            />
          )}
          {route.page === 'pranchas' && (
            <BoardsLineup
              heightCm={heightCm}
              recommendedId={recommendation.board.id}
              openId={route.boardId && isBoardId(route.boardId) ? route.boardId : null}
              onOpen={(id) => navigate(id ? PATHS.prancha(id) : PATHS.pranchas, { keepScroll: true })}
            />
          )}
          {route.page === 'minha-prancha' && (
            <Hero
              inputs={inputs}
              onChange={(patch) => setInputs((prev) => ({ ...prev, ...patch }))}
              weightKg={weightKg}
              heightCm={heightCm}
              recommendation={recommendation}
              beach={beach}
              conditions={conditions}
              loading={marine.loading}
              error={marine.error}
              onRetry={marine.retry}
            />
          )}
          {route.page === 'nao-achou' && (
            <section className="wrap not-found">
              <h2>Essa página não existe</h2>
              <p>
                <Link to={PATHS.mar}>Voltar pro painel do mar</Link>
              </p>
            </section>
          )}
        </main>
        <Footer onReplayIntro={replayIntro} />
      </div>
    </>
  );
}
