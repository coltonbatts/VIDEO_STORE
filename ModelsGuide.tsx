import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ArrowUpDown,
  ArrowUpRight,
  AudioLines,
  Clock3,
  Film,
  Heart,
  Image,
  Monitor,
  NotebookPen,
  RefreshCcw,
  Search,
  VolumeX,
  X,
} from "lucide-react";
import { money, supports, type Clip, type Model } from "./shared";
import {
  describeModel,
  matchesGoal,
  matchesModelSearch,
  modelTrackRecord,
  type GoalFilter,
  type ModelInfo,
  type TrackRecord,
} from "./modelGuide";
import { brandOf, brandStyle } from "./brands";
import "./models.css";

/** Rounds up for the tiles. The exact estimate is in the tooltip. */
const tag = (n: number) =>
  "$" +
  (n < 0.1 ? +n.toFixed(3) : (Math.ceil(n * 100 - 1e-6) / 100).toFixed(2));

/** Company logo at an even visual weight. Falls back to the name for new companies. */
function Logo({
  provider,
  light,
  size = 1,
}: {
  provider: string;
  light?: boolean;
  size?: number;
}) {
  const b = brandOf(provider);
  if (!b) return <strong className="logoName">{provider}</strong>;
  // Wide logos get less height, so all of them cover a similar area.
  const height = Math.round((size * b.weight * 74) / Math.sqrt(b.ratio));
  return (
    <img
      className="logo"
      src={`/brands/${b.id}${light ? "-light" : ""}.svg`}
      alt={b.name}
      width={Math.round(height * b.ratio)}
      height={height}
    />
  );
}

/** Groups models by company and keeps the order they arrive in. */
function byCompany<T extends { info: ModelInfo }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const x of items) {
    const g = groups.get(x.info.provider);
    if (g) g.push(x);
    else groups.set(x.info.provider, [x]);
  }
  return [...groups];
}

const NOTES_KEY = "labModelNotes";

function loadNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveNotes(next: Record<string, string>) {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

export function getModelNote(id: string): string {
  return loadNotes()[id] ?? "";
}

export function ModelHint({
  model,
  imageMode,
  record,
  onBrowse,
}: {
  model: Model;
  imageMode: boolean;
  record?: TrackRecord;
  onBrowse?: () => void;
}) {
  const info = useMemo(
    () => describeModel(model, imageMode),
    [model, imageMode],
  );
  const note = getModelNote(model.id);
  return (
    <div className="modelHint">
      <Logo provider={info.provider} light size={0.52} />
      <div className="line">
        <strong>{info.tagline}</strong>
        <span className={"tierPill tier-" + info.tier}>{info.tierLabel}</span>
      </div>
      <p>{info.bestFor}</p>
      {info.watchOut && (
        <small className="watchOut">
          <AlertCircle />
          {info.watchOut}
        </small>
      )}
      {info.rateSummary && <small className="rates">{info.rateSummary}</small>}
      {note && <blockquote className="hintNote">{note}</blockquote>}
      {(record || onBrowse) && (
        <div className="line hintFoot">
          {record ? (
            <small className="trackRecord">
              {record.favorites > 0 && (
                <>
                  <Heart fill="currentColor" />
                  {record.favorites} favorite{record.favorites === 1 ? "" : "s"}{" "}
                  ·{" "}
                </>
              )}
              {record.clips} revealed clip{record.clips === 1 ? "" : "s"}
            </small>
          ) : (
            <span />
          )}
          {onBrowse && (
            <button className="link" type="button" onClick={onBrowse}>
              Compare all models
              <ArrowUpRight />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const GOALS: { id: GoalFilter; label: string }[] = [
  { id: "all", label: "Ready to use" },
  { id: "sketch", label: "Quick sketch ≤ $0.10" },
  { id: "budget", label: "Under $0.15" },
  { id: "audio", label: "Native audio" },
  { id: "analog43", label: "4:3 framing" },
  { id: "long", label: "Long takes 15s+" },
  { id: "uhd", label: "4K" },
];

type Props = {
  models: Model[];
  history: Clip[];
  fresh: boolean;
  filter: string;
  search: string;
  onFilter: (f: string) => void;
  onSearch: (q: string) => void;
  onRefresh: () => void;
  onSelect: (model: Model, imageMode: boolean) => void;
};

export function ModelsGuide({
  models,
  history,
  fresh,
  filter,
  search,
  onFilter,
  onSearch,
  onRefresh,
  onSelect,
}: Props) {
  const [goal, setGoal] = useState<GoalFilter>("all");
  const [sortBy, setSortBy] = useState<"price" | "favorites">("price");
  const [notes, setNotes] = useState<Record<string, string>>(loadNotes);
  const [editing, setEditing] = useState<string>("");
  const [draftNote, setDraftNote] = useState<string>("");
  const [company, setCompany] = useState("");

  const records = useMemo(() => modelTrackRecord(history), [history]);
  const hasAnyFavorites = useMemo(
    () => Object.values(records).some((r) => r.favorites > 0),
    [records],
  );
  const hasAnyRevealed = useMemo(
    () => Object.keys(records).length > 0,
    [records],
  );

  const imageMode = filter === "Image";

  const described = useMemo(() => {
    return models.map((m) => {
      const useImg =
        filter === "Image" ||
        (filter !== "Text" && !!m.required_input_modalities?.includes("image"));
      return { info: describeModel(m, useImg), useImg };
    });
  }, [models, filter]);

  const modeFiltered = useMemo(() => {
    return described.filter(({ info, useImg }) => {
      if (filter === "Text") return supports(info.model, false);
      if (filter === "Image") return supports(info.model, true);
      return true || useImg;
    });
  }, [described, filter]);

  const readyAll = useMemo(
    () => modeFiltered.filter((x) => x.info.usable),
    [modeFiltered],
  );

  const goalCounts = useMemo(() => {
    const counts: Record<GoalFilter, number> = {
      all: readyAll.length,
      sketch: 0,
      budget: 0,
      audio: 0,
      analog43: 0,
      long: 0,
      uhd: 0,
      favorites: 0,
    };
    for (const { info } of readyAll) {
      const rec = records[info.model.id];
      if (matchesGoal(info, "sketch", rec)) counts.sketch++;
      if (matchesGoal(info, "budget", rec)) counts.budget++;
      if (matchesGoal(info, "audio", rec)) counts.audio++;
      if (matchesGoal(info, "analog43", rec)) counts.analog43++;
      if (matchesGoal(info, "long", rec)) counts.long++;
      if (matchesGoal(info, "uhd", rec)) counts.uhd++;
      if (matchesGoal(info, "favorites", rec)) counts.favorites++;
    }
    return counts;
  }, [readyAll, records]);

  const activeGoal = goal === "favorites" && !hasAnyFavorites ? "all" : goal;

  const companies = useMemo(
    () =>
      byCompany(
        [...readyAll].sort(
          (a, b) =>
            (a.info.minPrice ?? Infinity) - (b.info.minPrice ?? Infinity),
        ),
      ).map(([id]) => id),
    [readyAll],
  );
  const activeCompany = companies.includes(company) ? company : "";

  const visibleReady = useMemo(() => {
    return readyAll
      .filter(({ info }) => {
        const rec = records[info.model.id];
        return (
          (!activeCompany || info.provider === activeCompany) &&
          matchesGoal(info, activeGoal, rec) &&
          matchesModelSearch(info, search, notes[info.model.id])
        );
      })
      .sort((a, b) => {
        if (sortBy === "favorites") {
          const fa = records[a.info.model.id]?.favorites ?? 0;
          const fb = records[b.info.model.id]?.favorites ?? 0;
          if (fb !== fa) return fb - fa;
          const ca = records[a.info.model.id]?.clips ?? 0;
          const cb = records[b.info.model.id]?.clips ?? 0;
          if (cb !== ca) return cb - ca;
        }
        return (a.info.minPrice ?? Infinity) - (b.info.minPrice ?? Infinity);
      });
  }, [readyAll, activeCompany, activeGoal, search, notes, records, sortBy]);

  const visibleUnavailable = useMemo(() => {
    return described
      .filter(({ info }) => {
        if (
          info.usable &&
          (filter === "All" ||
            (filter === "Text" ? info.canText : info.canImage))
        )
          return false;
        if (filter === "Image" && !info.canImage) return false;
        return matchesModelSearch(info, search, notes[info.model.id]);
      })
      .sort((a, b) => a.info.shortName.localeCompare(b.info.shortName));
  }, [described, filter, search, notes]);

  function openNote(id: string) {
    setEditing(id);
    setDraftNote(notes[id] ?? "");
  }

  function commitNote(id: string) {
    const trimmed = draftNote.trim();
    const next = { ...notes };
    if (trimmed) next[id] = trimmed;
    else delete next[id];
    setNotes(next);
    saveNotes(next);
    setEditing("");
  }

  function renderCard(info: ModelInfo, useImg: boolean) {
    const rec = records[info.model.id];
    const personal = notes[info.model.id];
    const isEditing = editing === info.model.id;
    return (
      <article className="modelCard" key={info.model.id}>
        <div className="modelHead">
          <h3>
            {info.shortName}
            {info.isNew && <em>New</em>}
          </h3>
          <div className="modelPrice">
            <strong
              title={info.minPrice !== null ? money(info.minPrice) : undefined}
            >
              {info.minPrice !== null ? tag(info.minPrice) : "Unavailable"}
            </strong>
            {info.minSpec && <small>{info.minSpec}</small>}
          </div>
        </div>
        <p className="modelTagline">{info.tagline}</p>
        <div className="specRow">
          <span className="specChip">
            <Clock3 />
            {info.durationsLabel}
          </span>
          {info.resolutions.length > 0 && (
            <span className="specChip">
              <Monitor />
              {info.resolutions.length > 1
                ? info.resolutions[0] + "–" + info.resolutions.at(-1)
                : info.resolutions[0]}
            </span>
          )}
          <span className="specChip">
            {info.hasAudio ? <AudioLines /> : <VolumeX />}
            {info.hasAudio
              ? info.audioPricing === "extra"
                ? "Audio extra"
                : "Audio"
              : "Silent"}
          </span>
          {info.has43 && (
            <span className="specChip">
              <Film />
              4:3
            </span>
          )}
          {!info.canText && info.canImage && (
            <span className="specChip">
              <Image />
              Needs a first frame
            </span>
          )}
        </div>
        {rec && (
          <span className="trackRecord">
            {rec.favorites > 0 && (
              <>
                <Heart fill="currentColor" />
                {rec.favorites} favorite{rec.favorites === 1 ? "" : "s"} ·{" "}
              </>
            )}
            {rec.clips} revealed clip{rec.clips === 1 ? "" : "s"}
          </span>
        )}
        <details className="modelMore">
          <summary>
            {info.watchOut && <AlertCircle aria-label="Has a warning" />}
            Details
            <ChevronDown />
          </summary>
          <div className="modelMoreBody">
            <p>{info.bestFor}</p>
            {info.watchOut && (
              <div className="watchOut">
                <AlertCircle />
                <span>{info.watchOut}</span>
              </div>
            )}
            {info.rateSummary && (
              <small className="rates">{info.rateSummary}</small>
            )}
            <small className="modelId">
              {info.modesLabel} · {info.resolutions.join(", ")} ·{" "}
              {info.model.id}
            </small>
            {!isEditing && (
              <button
                type="button"
                className="link"
                onClick={() => openNote(info.model.id)}
              >
                <NotebookPen />
                {personal ? "Edit note" : "Add personal note"}
              </button>
            )}
          </div>
        </details>

        {personal && !isEditing && (
          <blockquote className="personalNote">{personal}</blockquote>
        )}

        {isEditing && (
          <div className="noteEditor">
            <input
              aria-label={"Personal note for " + info.shortName}
              maxLength={300}
              placeholder="e.g. Great for fluorescent camcorder grain, skip for dialogue…"
              value={draftNote}
              autoFocus
              onChange={(e) => setDraftNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitNote(info.model.id);
                if (e.key === "Escape") setEditing("");
              }}
            />
            <button
              type="button"
              className="noteSave"
              onClick={() => commitNote(info.model.id)}
            >
              Save
            </button>
            <button
              type="button"
              className="link"
              onClick={() => setEditing("")}
            >
              Cancel
            </button>
          </div>
        )}
        <button
          className="modelUse"
          disabled={!info.usable}
          aria-label={"Use " + info.shortName + " in Create"}
          onClick={() => onSelect(info.model, useImg)}
        >
          Use in Create
        </button>
      </article>
    );
  }

  return (
    <section className="modelsPage">
      <div className="line">
        <h1>Models</h1>
        <button onClick={onRefresh}>
          <RefreshCcw />
          {fresh ? "Refresh catalog" : "Offline catalog · Retry"}
        </button>
      </div>
      <p className="modelsIntro">
        Prices are for the shortest, smallest clip. Revealed clips count toward
        your track record; blind ones stay hidden.
      </p>

      <div className="companyBar" role="group" aria-label="Filter by company">
        <button
          type="button"
          aria-pressed={!activeCompany}
          onClick={() => setCompany("")}
        >
          All companies
        </button>
        {companies.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={activeCompany === id}
            title={brandOf(id)?.name ?? id}
            onClick={() => setCompany(activeCompany === id ? "" : id)}
          >
            <Logo provider={id} light size={0.62} />
          </button>
        ))}
      </div>

      <div className="modelControls">
        <div className="modelSearch">
          <Search />
          <input
            aria-label="Search models"
            placeholder="Search models, strengths, 4:3, audio, or notes…"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onSearch("");
            }}
          />
          {search && (
            <button
              type="button"
              title="Clear search"
              onClick={() => onSearch("")}
            >
              <X />
            </button>
          )}
        </div>
        <div className="modeTabs" role="group" aria-label="Input mode">
          {["All", "Text", "Image"].map((f) => (
            <button
              key={f}
              type="button"
              className={filter === f ? "on" : ""}
              onClick={() => onFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
        {hasAnyRevealed && (
          <button
            type="button"
            className={"sortToggle" + (sortBy === "favorites" ? " on" : "")}
            aria-pressed={sortBy === "favorites"}
            onClick={() =>
              setSortBy(sortBy === "price" ? "favorites" : "price")
            }
          >
            <ArrowUpDown />
            {sortBy === "favorites"
              ? "Sorted: Your favorites"
              : "Sort: Lowest price"}
          </button>
        )}
      </div>

      <div className="goalBar" role="group" aria-label="Filter by goal">
        {GOALS.map((g) => (
          <button
            key={g.id}
            type="button"
            className={"goalPill" + (activeGoal === g.id ? " on" : "")}
            disabled={g.id !== "all" && goalCounts[g.id] === 0}
            onClick={() => setGoal(g.id)}
          >
            {g.label}
            <small>{goalCounts[g.id]}</small>
          </button>
        ))}
        {hasAnyFavorites && (
          <button
            type="button"
            className={"goalPill" + (activeGoal === "favorites" ? " on" : "")}
            onClick={() => setGoal("favorites")}
          >
            <Heart
              fill={activeGoal === "favorites" ? "currentColor" : "none"}
            />
            My favorites
            <small>{goalCounts.favorites}</small>
          </button>
        )}
      </div>

      <div className="modelsSummary line">
        <small>
          Showing {visibleReady.length} of {readyAll.length} ready models
          {imageMode ? " (priced with first frame)" : ""}
        </small>
        {(activeGoal !== "all" ||
          activeCompany ||
          search ||
          filter !== "All") && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setGoal("all");
              setCompany("");
              onFilter("All");
              onSearch("");
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      {visibleReady.length > 0 ? (
        <div className="companies">
          {byCompany(visibleReady).map(([id, items]) => (
            <section
              className={"company company-" + id}
              key={id}
              style={brandStyle(brandOf(id))}
              aria-label={brandOf(id)?.name ?? id}
            >
              <div className="companyHead">
                <h2>
                  <Logo provider={id} size={1.45} />
                </h2>
                <p>
                  {id === "x-ai" && "SpaceXSI · "}
                  {items.length} model{items.length === 1 ? "" : "s"} from{" "}
                  {tag(
                    Math.min(...items.map((x) => x.info.minPrice ?? Infinity)),
                  )}
                </p>
              </div>
              <div className="modelCards">
                {items.map(({ info, useImg }) => renderCard(info, useImg))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="emptyModels">
          <p>No ready models match these filters.</p>
          <button
            type="button"
            className="link"
            onClick={() => {
              setGoal("all");
              setCompany("");
              onFilter("All");
              onSearch("");
            }}
          >
            Show all ready models
          </button>
        </div>
      )}

      {visibleUnavailable.length > 0 && !activeCompany && (
        <div className="notReady">
          <h2>Not ready here yet</h2>
          <div className="notReadyGrid">
            {byCompany(visibleUnavailable).map(([id, items]) => (
              <details
                className={"company notReadyCard company-" + id}
                key={
                  id + (search.trim() && !visibleReady.length ? "-open" : "")
                }
                style={brandStyle(brandOf(id))}
                open={Boolean(search.trim()) && visibleReady.length === 0}
              >
                <summary>
                  <Logo provider={id} size={0.85} />
                  <span>
                    {items.length} model{items.length === 1 ? "" : "s"}
                    <ChevronDown />
                  </span>
                </summary>
                <ul>
                  {items.map(({ info }) => (
                    <li key={info.model.id} title={info.model.id}>
                      <strong>{info.shortName}</strong>
                      {info.profile && <p>{info.profile.tagline}</p>}
                      <small>
                        {info.unavailableReason ??
                          "Image-to-video only — switch to Image mode to use with a first frame."}
                      </small>
                      {!info.canText && info.canImage && filter === "Text" && (
                        <button
                          type="button"
                          className="link"
                          onClick={() => onFilter("Image")}
                        >
                          Switch to Image
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
