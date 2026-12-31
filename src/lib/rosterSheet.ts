// The template: a workbook of classes and students, to fill in elsewhere and
// import (lib/classList.ts reads it). It has a Classes sheet (Class, Grade,
// Subject, Room) and a Students sheet (Class, Surname, Name, Adam number,
// Gender, Flags, Notes, Student ID), for every class or for one.

import { safeClassName } from "./classNames";
import { ClassInfo, Student, byName } from "./types";
import { SheetSpec } from "./xlsx";

const CLASS_COLUMNS = ["Class", "Grade", "Subject", "Room"];
const STUDENT_COLUMNS = ["Class", "Surname", "Name", "Adam number", "Gender", "Flags", "Notes", "Student ID"];

/**
 * The workbook for some classes: one Classes row each, their students (by
 * surname) on the Students sheet, and an About sheet on how to use it.
 */
export function rosterWorkbook(classes: ClassInfo[], studentsByClass: Map<string, Student[]>, forOneClass: boolean): SheetSpec[] {
  const students = classes.flatMap((c) =>
    [...(studentsByClass.get(c.name) ?? [])]
      .sort(byName)
      .map((s) => [c.name, s.lastName, s.firstName, s.adamNo, s.gender, s.flags.split(";").join("; "), s.notes, s.id]),
  );
  return [
    { name: "Students", columns: STUDENT_COLUMNS, rows: students },
    { name: "Classes", columns: CLASS_COLUMNS, rows: classes.map((c) => [c.name, c.year, c.subject, c.room]) },
    {
      name: "About",
      columns: ["ClassKernel classes and students", ""],
      rows: [
        ["How to use", "Students: one row per student, with their class in the Class column. New rows become new students."],
        ["", `Classes: one row per class. ${forOneClass ? "This file has one, but you can add others: a" : "A"} class named here or on the Students sheet that doesn't exist yet is created.`],
        ["", "A blank cell leaves that detail as it is in ClassKernel. Nobody is taken out unless you say so when you import."],
        ["", "Flags are separated by ; or , (e.g. SEN; Medical). Students are recognised by Student ID, then Adam number, then name, so keep those columns."],
        ["", `Save the file, then choose it in ClassKernel: ${forOneClass ? "Settings › Students › Import students" : "Import class lists, on Home"}. You see what changes before it's saved.`],
      ],
    },
  ];
}

/** A file name for the workbook. */
export function rosterFileName(oneClass?: string): string {
  return oneClass ? `Students - ${safeClassName(oneClass) || "class"}.xlsx` : "Classes and students.xlsx";
}
