/**
 * The story the product mockups tell, in each language a piece can be written in.
 *
 * One person, one 18:00 session: Estudio Norte assigns the program, the person logs it in
 * Allfit Space, and the studio reviews it in Allfit Studio. The phone and the panel read the
 * same exercises, so the two screens always agree.
 *
 * Copied on purpose from `allfitone-landing-page` (`src/lib/content.ts`), which owns the
 * landing's version. The two may diverge: a piece can need a different session than the page.
 */

import type { Lang } from "../brand.ts";

export type MockupKind = "space-session" | "studio-review" | "fitness-id";
export const mockupKinds: readonly MockupKind[] = ["space-session", "studio-review", "fitness-id"];

export interface Exercise {
  name: string;
  sets: number;
  reps: string;
  load: number | null;
  /** Sets logged so far, for the session under way. */
  done: number;
  /** Reps logged in the finished session, for the review. */
  logged: string;
}

export interface MockupCopy {
  person: string;
  sessionName: string;
  organization: string;
  session: { status: string; plan: string; setOf: string; reps: string; logSet: string };
  review: {
    section: string;
    status: string;
    columns: [string, string, string];
    asPlanned: string;
    fewerReps: string;
    programLabel: string;
    program: string;
    programWeek: string;
    accessLabel: string;
    access: string;
    accessPurpose: string;
    action: string;
  };
  fitnessId: { fields: string[]; footer: string };
  exercises: Exercise[];
}

export const mockupCopy: Record<Lang, MockupCopy> = {
  es: {
    person: "Kevin",
    sessionName: "Fuerza · Tren superior",
    organization: "Estudio Norte",
    session: {
      status: "En curso · 24 min",
      plan: "Programa de Estudio Norte · Semana 3 de 4",
      setOf: "Serie {set} de {sets}",
      reps: "reps",
      logSet: "Registrar serie",
    },
    review: {
      section: "Personas",
      status: "Hoy, 18:00 · terminada",
      columns: ["Ejercicio", "Plan", "Registrado"],
      asPlanned: "Según el plan",
      fewerReps: "{n} reps menos",
      programLabel: "Programa asignado",
      program: "Fuerza · 4 semanas",
      programWeek: "Semana 3 de 4",
      accessLabel: "Acceso",
      access: "Historial de entrenamiento",
      accessPurpose: "Para seguir su programa. Lo autorizó {name}.",
      action: "Ajustar la próxima sesión",
    },
    fitnessId: {
      fields: [
        "Objetivos",
        "Historial de entrenamiento",
        "Marcas personales",
        "Métricas y progreso",
        "Membresías y reservas",
        "Relaciones profesionales",
        "Logros y certificados",
        "Datos autorizados de wearables",
      ],
      footer: "Permanece contigo",
    },
    exercises: [
      { name: "Press de banca", sets: 4, reps: "8", load: 60, done: 4, logged: "8" },
      { name: "Remo con barra", sets: 4, reps: "10", load: 50, done: 2, logged: "10" },
      { name: "Press militar", sets: 3, reps: "10", load: 30, done: 0, logged: "8" },
      { name: "Dominadas", sets: 3, reps: "máx.", load: null, done: 0, logged: "6" },
    ],
  },
  en: {
    person: "Kevin",
    sessionName: "Strength · Upper body",
    organization: "Estudio Norte",
    session: {
      status: "In progress · 24 min",
      plan: "Estudio Norte program · Week 3 of 4",
      setOf: "Set {set} of {sets}",
      reps: "reps",
      logSet: "Log set",
    },
    review: {
      section: "People",
      status: "Today, 18:00 · finished",
      columns: ["Exercise", "Plan", "Logged"],
      asPlanned: "As planned",
      fewerReps: "{n} fewer reps",
      programLabel: "Assigned program",
      program: "Strength · 4 weeks",
      programWeek: "Week 3 of 4",
      accessLabel: "Access",
      access: "Training history",
      accessPurpose: "To follow the program. Granted by {name}.",
      action: "Adjust the next session",
    },
    fitnessId: {
      fields: [
        "Goals",
        "Training history",
        "Personal records",
        "Metrics and progress",
        "Memberships and bookings",
        "Professional relationships",
        "Achievements and certificates",
        "Authorized wearable data",
      ],
      footer: "Stays with you",
    },
    exercises: [
      { name: "Bench press", sets: 4, reps: "8", load: 60, done: 4, logged: "8" },
      { name: "Barbell row", sets: 4, reps: "10", load: 50, done: 2, logged: "10" },
      { name: "Overhead press", sets: 3, reps: "10", load: 30, done: 0, logged: "8" },
      { name: "Pull-ups", sets: 3, reps: "max", load: null, done: 0, logged: "6" },
    ],
  },
};

export function exerciseTarget(exercise: Pick<Exercise, "sets" | "reps" | "load">): string {
  return exercise.load === null
    ? `${exercise.sets} × ${exercise.reps}`
    : `${exercise.sets} × ${exercise.reps} · ${exercise.load} kg`;
}
