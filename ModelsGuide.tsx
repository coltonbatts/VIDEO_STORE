import React, { useMemo, useState } from "react";
import {
  AlertCircle,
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
  Sparkles,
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
import "./models.css";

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

  const activeGoal =
    goal === "favorites" && !hasAnyFavorites ? "all" : goal;

  const visibleReady = useMemo(() => {
    return readyAll
      .filter(({ info }) => {
        const rec = records[info.model.id];
        return (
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
  }, [readyAll, activeGoal, search, notes, records, sortBy]);

  const visibleUnavailable = useMemo(() => {
    return described
      .filter(({ info }) => {
        if (info.usable && (filter === "All" || (filter === "Text" ? info.canText : info.canImage)))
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
          <div className="modelTitle">
            <div className="modelNameRow">
              <h3>{info.shortName}</h3>
              <span className={"tierPill tier-" + info.tier}>
                {info.tierLabel}
              </span>
              {info.isNew && <em>New</em>}
            </div>
            <small className="modelId">
              {info.model.id}
              {!info.canText && info.canImage ? " · First frame required" : ""}
            </small>
          </div>
          <div className="modelPriceAction">
            <div className="modelPrice">
              <strong>
                {info.minPrice !== null ? money(info.minPrice) : "Unavailable"}
              </strong>
              {info.minSpec && <small>from {info.minSpec}</small>}
            </div>
            <button
              className="primary modelUse"
              disabled={!info.usable}
              onClick={() => onSelect(info.model, useImg)}
            >
              Use in Create
            </button>
          </div>
        </div>

        <p className="modelTagline">{info.tagline}</p>
        <p className="modelBest">{info.bestFor}</p>

        {info.watchOut && (
          <div className="watchOut">
            <AlertCircle />
            <span>{info.watchOut}</span>
          </div>
        )}

        <div className="specRow">
          <span className="specChip">
            <Image />
            {info.modesLabel}
          </span>
          <span className="specChip">
            <Clock3 />
            {info.durationsLabel}
          </span>
          {info.resolutions.length > 0 && (
            <span className="specChip">
              <Monitor />
              {info.resolutions.join(" · ")}
            </span>
          )}
          <span className={"specChip" + (info.hasAudio ? " lit" : "")}>
            {info.hasAudio ? <AudioLines /> : <VolumeX />}
            {info.hasAudio
              ? info.audioPricing === "extra"
                ? "Audio (+extra)"
                : "Audio included"
              : "Silent"}
          </span>
          {info.has43 && (
            <span className="specChip lit">
              <Film />
              4:3 supported
            </span>
          )}
        </div>

        {info.rateSummary && (
          <small className="rates">Rates: {info.rateSummary}</small>
        )}

        <div className="modelFoot">
          <div className="footLeft">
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
          </div>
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
        Compare what each model is best at, its framing limits, and real
        per-second rates before spending. Your blind track record only counts
        revealed clips.
      </p>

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
            {sortBy === "favorites" ? "Sorted: Your favorites" : "Sort: Lowest price"}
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
            {g.id === "all" && <Sparkles />}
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
            <Heart fill={activeGoal === "favorites" ? "currentColor" : "none"} />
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
        {(activeGoal !== "all" || search || filter !== "All") && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setGoal("all");
              onFilter("All");
              onSearch("");
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      {visibleReady.length > 0 ? (
        <div className="modelCards">
          {visibleReady.map(({ info, useImg }) => renderCard(info, useImg))}
        </div>
      ) : (
        <div className="emptyModels">
          <p>No ready models match these filters.</p>
          <button
            type="button"
            className="link"
            onClick={() => {
              setGoal("all");
              onFilter("All");
              onSearch("");
            }}
          >
            Show all ready models
          </button>
        </div>
      )}

      {visibleUnavailable.length > 0 && (
        <details
          className="unavailableList"
          open={Boolean(search.trim()) && visibleReady.length === 0}
        >
          <summary>
            Unavailable in Video Store ({visibleUnavailable.length}) — why these
            can’t be run yet
          </summary>
          <div className="unavailableRows">
            {visibleUnavailable.map(({ info }) => (
              <div className="unavailableRow" key={info.model.id}>
                <div>
                  <strong>{info.shortName}</strong>
                  <small>{info.model.id}</small>
                  {info.profile && (
                    <p className="unavailableTag">{info.profile.tagline}</p>
                  )}
                  <small className="unavailableWhy">
                    {info.unavailableReason ??
                      "Image-to-video only — switch to Image mode to use with a first frame."}
                  </small>
                </div>
                {!info.canText && info.canImage && filter === "Text" ? (
                  <button
                    type="button"
                    className="link"
                    onClick={() => onFilter("Image")}
                  >
                    Switch to Image
                  </button>
                ) : (
                  <span className="tierPill tier-unavailable">Unavailable</span>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
