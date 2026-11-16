/**
 * The product mockups a piece can show, and the story the drawn ones tell.
 *
 * The Allfit Space phone shows captures of the app, with the app's own sample person and
 * data (`captures.ts`). The Allfit Studio panel and the Fitness ID card are drawn, and read
 * their copy from here in each language a piece can be written in: one person, one 18:00
 * session that Estudio Norte assigned and now reviews.
 *
 * That copy is copied on purpose from `allfitone-landing-page` (`src/lib/content.ts`), which
 * owns the landing's version. The two may diverge: a piece can need a different session.
 */

import type { Lang } from "../brand.ts";

export type MockupKind = "space-session" | "space-today" | "space-history" | "space-food" | "studio-review" | "fitness-id";
export const mockupKinds: readonly MockupKind[] = ["space-session", "space-today", "space-history", "space-food", "studio-review", "fitness-id"];

/**
 * What a layout needs to know of a mockup: a phone stands tall and can run off the canvas,
 * a panel lies wide, a card can stand or lie. Nothing lays out by a mockup's name.
 */
export type MockupShape = "phone" | "panel" | "card";
export const mockupShapes: Record<MockupKind, MockupShape> = {
  "space-session": "phone",
  "space-today": "phone",
  "space-history": "phone",
  "space-food": "phone",
  "studio-review": "panel",
  "fitness-id": "card",
};

export interface Exercise {
  name: string;
  sets: number;
  reps: string;
  load: number | null;
  /** Reps logged in the finished session, for the review. */
  logged: string;
}

export interface MockupCopy {
  person: string;
  sessionName: string;
  organization: string;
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
      { name: "Press de banca", sets: 4, reps: "8", load: 60, logged: "8" },
      { name: "Remo con barra", sets: 4, reps: "10", load: 50, logged: "10" },
      { name: "Press militar", sets: 3, reps: "10", load: 30, logged: "8" },
      { name: "Dominadas", sets: 3, reps: "máx.", load: null, logged: "6" },
    ],
  },
  en: {
    person: "Kevin",
    sessionName: "Strength · Upper body",
    organization: "Estudio Norte",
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
      { name: "Bench press", sets: 4, reps: "8", load: 60, logged: "8" },
      { name: "Barbell row", sets: 4, reps: "10", load: 50, logged: "10" },
      { name: "Overhead press", sets: 3, reps: "10", load: 30, logged: "8" },
      { name: "Pull-ups", sets: 3, reps: "max", load: null, logged: "6" },
    ],
  },
};

export function exerciseTarget(exercise: Pick<Exercise, "sets" | "reps" | "load">): string {
  return exercise.load === null
    ? `${exercise.sets} × ${exercise.reps}`
    : `${exercise.sets} × ${exercise.reps} · ${exercise.load} kg`;
}
