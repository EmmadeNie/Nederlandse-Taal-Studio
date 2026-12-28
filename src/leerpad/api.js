/**
 * Data access for the lesprogramma (master board) and leerpaden (student boards).
 * Permissions are enforced by RLS; see supabase/migrations/*_lesprogramma_and_leerpad.sql.
 */
import { supabase } from "../lib/supabase";
import { removeStoredFiles } from "./files";
import { LEVELS } from "../data/schema.js";

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

const LESSON_FIELDS =
  "id, lane_id, position, title, title_en, level, label_ids, explanation, explanation_en, exercises, exercises_en, links, word_list, sentence_list, topic_ids, verb_ids, " +
  "attachments:lesson_attachments(id, file_name, mime_type, size_bytes, storage_path, created_at)";

import { levelLanePosition } from "./positions";

export { positionBetween } from "./positions";

const nextPosition = (items) =>
  items.length ? Math.max(...items.map((i) => i.position)) + 1 : 1;

// ----- Lesprogramma -----

export async function loadProgram() {
  const [lanes, lessons] = await Promise.all([
    supabase.from("lesson_lanes").select("id, name, position, is_focus").order("position").then(check),
    supabase.from("lessons").select(LESSON_FIELDS).order("position").then(check),
  ]);
  return { lanes, lessons };
}

export const createLessonLane = (name, lanes) =>
  supabase
    .from("lesson_lanes")
    .insert({ name, position: nextPosition(lanes) })
    .select("id, name, position, is_focus")
    .single()
    .then(check);

export const renameLessonLane = (id, name) =>
  supabase.from("lesson_lanes").update({ name }).eq("id", id).then(check);

export const moveLessonLane = (id, position) =>
  supabase.from("lesson_lanes").update({ position }).eq("id", id).then(check);

/** Make a lane the board's middle lane (null: none). One per board, so clear first. */
export async function setFocusLessonLane(laneId) {
  await supabase.from("lesson_lanes").update({ is_focus: false }).eq("is_focus", true).then(check);
  if (laneId) await supabase.from("lesson_lanes").update({ is_focus: true }).eq("id", laneId).then(check);
}

export const deleteLessonLane = (id) =>
  supabase.from("lesson_lanes").delete().eq("id", id).then(check);

export const createLesson = (fields) =>
  supabase.from("lessons").insert(fields).select(LESSON_FIELDS).single().then(check);

export const updateLesson = (id, patch) =>
  supabase
    .from("lessons")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(LESSON_FIELDS)
    .single()
    .then(check);

export async function deleteLesson(id) {
  // Remember the stored files; their rows go with the lesson (cascade).
  const files = await supabase
    .from("lesson_attachments")
    .select("storage_path")
    .eq("lesson_id", id)
    .then(check);
  const { error } = await supabase.from("lessons").delete().eq("id", id);
  if (error?.code === "23503") {
    throw new Error("lp.err.lessonInUse");
  }
  if (error) throw new Error(error.message);
  await removeStoredFiles(files.map((f) => f.storage_path));
}

/** Students that have this lesson on their leerpad: [{ id, name }]. */
export async function studentsWithLesson(lessonId) {
  const rows = await supabase
    .from("steps")
    .select("student_id, student:profiles(display_name, email)")
    .eq("lesson_id", lessonId)
    .then(check);
  return rows.map((r) => ({
    id: r.student_id,
    name: r.student?.display_name || r.student?.email || "Onbekend",
  }));
}

/** Where a lesson is on leerpaden, per step: [{ stepId, studentId, name, lane, status }]. */
export async function lessonUsage(lessonId) {
  const rows = await supabase
    .from("steps")
    .select("id, student_id, status, student:profiles(display_name, email), lane:leerpad_lanes(name)")
    .eq("lesson_id", lessonId)
    .then(check);
  return rows
    .map((r) => ({
      stepId: r.id,
      studentId: r.student_id,
      name: r.student?.display_name || r.student?.email || "Onbekend",
      lane: r.lane?.name || "",
      status: r.status || null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "nl"));
}

// ----- Leerpaden -----

export const listStudents = () =>
  supabase
    .from("profiles")
    .select("id, user_id, display_name, email, invite_code, invite_sent_at, in_les")
    .eq("role", "leerling")
    .order("display_name")
    .then(check);

/** Docent only: mark a student as one she actually teaches (quick switcher on Leerpaden). */
export const setInLes = (studentId, taught) =>
  supabase.rpc("set_in_les", { target_user: studentId, taught }).then(check);

export const ensureLeerpad = (studentId) =>
  supabase.rpc("ensure_leerpad_lanes", { student: studentId }).then(check);

/** Whose leerpad a card is on (null: no such card). */
export const stepStudent = (stepId) =>
  supabase
    .from("steps")
    .select("student_id")
    .eq("id", stepId)
    .maybeSingle()
    .then(check)
    .then((row) => row?.student_id ?? null);

export async function loadLeerpad(studentId, { withNotes = false } = {}) {
  const [lanes, steps] = await Promise.all([
    supabase
      .from("leerpad_lanes")
      .select("id, name, position, is_focus")
      .eq("student_id", studentId)
      .order("position")
      .then(check),
    supabase
      .from("steps")
      .select(`*, lesson:lessons(${LESSON_FIELDS})`)
      .eq("student_id", studentId)
      .order("position")
      .then(check),
  ]);
  let notes = {};
  if (withNotes && steps.length) {
    const rows = await supabase
      .from("step_notes")
      .select("step_id, note")
      .in("step_id", steps.map((s) => s.id))
      .then(check);
    notes = Object.fromEntries(rows.map((r) => [r.step_id, r.note]));
  }
  return { lanes, steps, notes };
}

export const createLeerpadLane = (studentId, name, lanes, position = nextPosition(lanes)) =>
  supabase
    .from("leerpad_lanes")
    .insert({ student_id: studentId, name, position })
    .select("id, name, position, is_focus")
    .single()
    .then(check);

export const renameLeerpadLane = (id, name) =>
  supabase.from("leerpad_lanes").update({ name }).eq("id", id).then(check);

export const moveLeerpadLane = (id, position) =>
  supabase.from("leerpad_lanes").update({ position }).eq("id", id).then(check);

export async function setFocusLeerpadLane(studentId, laneId) {
  await supabase.from("leerpad_lanes").update({ is_focus: false }).eq("student_id", studentId).eq("is_focus", true).then(check);
  if (laneId) await supabase.from("leerpad_lanes").update({ is_focus: true }).eq("id", laneId).then(check);
}

export const deleteLeerpadLane = (id) =>
  supabase.from("leerpad_lanes").delete().eq("id", id).then(check);

export const moveStep = (id, laneId, position) =>
  supabase.rpc("move_step", { step: id, to_lane: laneId, new_position: position }).then(check);

export const createStep = (fields) =>
  supabase
    .from("steps")
    .insert(fields)
    .select(`*, lesson:lessons(${LESSON_FIELDS})`)
    .single()
    .then(check);

export const updateStep = (id, patch) =>
  supabase.from("steps").update(patch).eq("id", id).then(check);

export const deleteStep = (id) => supabase.from("steps").delete().eq("id", id).then(check);

/** ⭐ Belangrijk on a step (the student on their own leerpad, or the docent). */
export const setStepImportant = (id, value) =>
  supabase.rpc("set_step_important", { step: id, value }).then(check);

export const setStepStatus = (id, status) =>
  supabase.rpc("set_step_status", { step: id, new_status: status }).then(check);

export const saveStepNote = (stepId, note) =>
  supabase
    .from("step_notes")
    .upsert({ step_id: stepId, note, updated_at: new Date().toISOString() })
    .then(check);

/** Put a lesson on a student's leerpad, in their first lane. */
export async function planLesson(lessonId, studentId) {
  await ensureLeerpad(studentId);
  const { lanes, steps } = await loadLeerpad(studentId);
  if (steps.some((s) => s.lesson_id === lessonId)) {
    throw new Error("lp.err.alreadyPlanned");
  }
  const lane = lanes[0];
  const inLane = steps.filter((s) => s.lane_id === lane.id);
  return createStep({
    student_id: studentId,
    lane_id: lane.id,
    lesson_id: lessonId,
    position: nextPosition(inLane),
  });
}

/** The lanes of a leerpad, creating the default ones if it doesn't have any yet. */
export async function leerpadLanes(studentId) {
  await ensureLeerpad(studentId);
  return supabase
    .from("leerpad_lanes")
    .select("id, name, position, is_focus")
    .eq("student_id", studentId)
    .order("position")
    .then(check);
}

/**
 * Put several lessons on a leerpad at the end of one lane, in the given order.
 * Lessons already on that leerpad are skipped. Returns { added, skipped }.
 */
/** Ids of the lessons that are on a student's leerpad already. */
export const plannedLessonIds = (studentId) =>
  supabase
    .from("steps")
    .select("lesson_id")
    .eq("student_id", studentId)
    .not("lesson_id", "is", null)
    .then(check)
    .then((rows) => new Set(rows.map((r) => r.lesson_id)));

/**
 * Put lessons on a student's leerpad, at the bottom of a lane. With levelOf
 * (lessonId → "A1" | null), each lesson goes to the lane named after its level
 * (made when missing); lessons without a level go to laneId.
 */
/** Fired on window when lessons were put on a leerpad outside the board (detail: { studentId }). */
export const LEERPAD_CHANGED = "nts-leerpad-changed";

export async function planLessons(lessonIds, studentId, laneId, { levelOf } = {}) {
  await ensureLeerpad(studentId);
  const { lanes, steps } = await loadLeerpad(studentId);
  const fallback = lanes.find((l) => l.id === laneId) || lanes[0];
  const planned = new Set(steps.map((s) => s.lesson_id).filter(Boolean));
  const todo = lessonIds.filter((id) => !planned.has(id));

  // Missing level lanes are made first, on the left of the board in level order (A1 | A0 | To do …).
  const allLanes = [...lanes];
  const named = (level) => allLanes.find((l) => l.name.trim().toUpperCase() === level);
  const needed = LEVELS.filter((lv) => todo.some((id) => levelOf?.(id) === lv));
  for (const level of needed) {
    if (!named(level))
      allLanes.push(await createLeerpadLane(studentId, level, allLanes, levelLanePosition(level, allLanes, LEVELS)));
  }
  const laneFor = (lessonId) => named(levelOf?.(lessonId)) || fallback;

  const rows = [];
  const next = {}; // next position per lane
  for (const id of todo) {
    const lane = laneFor(id);
    next[lane.id] ??= nextPosition(steps.filter((s) => s.lane_id === lane.id));
    rows.push({ student_id: studentId, lane_id: lane.id, lesson_id: id, position: next[lane.id]++ });
  }
  if (rows.length) {
    await supabase.from("steps").insert(rows).then(check);
    window.dispatchEvent(new CustomEvent(LEERPAD_CHANGED, { detail: { studentId } }));
  }
  const used = [...new Set(rows.map((r) => allLanes.find((l) => l.id === r.lane_id)?.name))];
  return { added: rows.length, skipped: lessonIds.length - todo.length, lanes: used };
}

/**
 * A new student's first board, after the tour put whole levels on it: the empty
 * Backlog goes (the level lanes are the backlog now), the first lesson of the
 * lowest chosen level (that has lessons) goes to Doing and the next three to To do, and the board opens on
 * To do, so the levels, what's next and what's now are all in view.
 * Only on a board that is still the untouched default (empty To do and Doing).
 */
export async function arrangeNewLeerpad(studentId, levels) {
  const { lanes, steps } = await loadLeerpad(studentId);
  const byName = (name) => lanes.find((l) => l.name.trim().toLowerCase() === name);
  const stepsIn = (lane) => steps.filter((s) => s.lane_id === lane.id).sort((a, b) => a.position - b.position);
  const [backlog, todo, doing] = [byName("backlog"), byName("to do"), byName("doing")];
  const levelLane = LEVELS.filter((lv) => levels.includes(lv))
    .map((lv) => byName(lv.toLowerCase()))
    .find((lane) => lane && stepsIn(lane).length);
  if (!todo || !doing || !levelLane || stepsIn(todo).length || stepsIn(doing).length) return;

  const [first, ...next] = stepsIn(levelLane);
  if (first) await moveStep(first.id, doing.id, 1);
  for (const [i, s] of next.slice(0, 3).entries()) await moveStep(s.id, todo.id, i + 1);
  if (backlog && !stepsIn(backlog).length) await deleteLeerpadLane(backlog.id);
  await setFocusLeerpadLane(studentId, todo.id);
  window.dispatchEvent(new CustomEvent(LEERPAD_CHANGED, { detail: { studentId } }));
}
