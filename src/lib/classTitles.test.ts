import { describe, expect, it } from "vitest";
import { aboutClass, classIn, classKey, gradeIn, isNoTitle, isOtherClass, letterIn, letterOf, schoolYear } from "./classTitles";

describe("the class that a title names", () => {
  it.each([
    ["10A PHSC", "10A PHSC"],
    ["Class list: 10A PHSC (Mr P. Reed)", "10A PHSC"],
    ["Class List for 11B - Physical Sciences - Mrs J Smith", "11B - Physical Sciences"],
    ["Students - 10A", "10A"],
    ["2027 - 10C PHSC", "10C PHSC"],
    ["10A PHSC 24 learners", "10A PHSC"],
    ["Class: Key L", "Key L"],
    ["G08 - Key C", "G08 - Key C"],
    ["Grade 10", "Grade 10"],
  ])("%s", (title, name) => expect(classIn(title)).toBe(name));

  it.each(["Physical Sciences", "Printed on 31 December 2026", "Page 1 of 4", "3 / 4", "42.5", "Boys 12", "12 boys", "Room: 14", "Class of 2027", "Class list 2027-01-12", "Term 1", "www.example.com/10A"])("none in %s", (title) => expect(classIn(title)).toBe(""));

  it("knows the names that programs give to a tab", () => {
    expect(["Sheet1", "Blad 2", "Class lists", "Page 3", "Students", ""].every(isNoTitle)).toBe(true);
    expect(["10A", "Key L", "Grade 10"].some(isNoTitle)).toBe(false);
  });
});

describe("what the name of a class says", () => {
  it.each([
    ["Grade 10A Physical Sciences 2027", { name: "10A", grade: "10", subject: "Physical Sciences", forYear: "2027", isGrade: false }],
    ["PHSC 10A", { name: "10A", grade: "10", subject: "Physical Sciences" }],
    ["10A Maths Lit", { name: "10A", subject: "Mathematical Literacy" }],
    ["8 Key L NS", { name: "8 Key L", grade: "8", subject: "Natural Sciences" }],
    ["10PHSC1", { name: "10PHSC1", grade: "10", subject: "Physical Sciences" }],
    ["Grade 12 Physics", { name: "Grade 12 Physics", grade: "12", subject: "" }],
    ["10 PHSC", { name: "10 PHSC", grade: "10", isGrade: true }],
  ])("%s", (title, about) => expect(aboutClass(title)).toMatchObject(about));

  it("finds the grade, and not the number of a set or a mark", () => {
    expect(["10A", "G08 - Key C", "Set 3", "Matric PHSC", "Block 2 Gr 11", "10.5", "42.5", "2027"].map(gradeIn)).toEqual(["10", "8", "", "12", "11", "10", "", ""]);
  });

  it("compares names however they're written", () => {
    const keys = ["Grade 10 A", "10a PHSC 2027", "G10A", "Gr. 10A", "PHSC 10A"].map(classKey);
    expect(new Set(keys).size).toBe(1);
    expect(classKey("10B")).not.toBe(keys[0]);
    expect(classKey("G08 - Key C")).toBe(classKey("8 Key C"));
  });

  it("finds the grade and the letter, at the start of a name or anywhere in a text", () => {
    expect(["7B-Science", "Grade 10 A", "10A2 PHSC", "Key L", "10A/B", "PHSC 10A"].map(letterOf)).toEqual(["7b", "10a", "10a2", "", "", "10a"]);
    expect(["Lab 2: PHSC 10A (test)", "PHSC10A", "Gr. 9 C", "10A - Newton's 2nd law", "G08D", "10 a.m. staff meeting", "Lunch at 10am", "Room 21B", "10A/B", "08:15 briefing"].map(letterIn)).toEqual(["10a", "10a", "9c", "10a", "8d", "", "", "", "", ""]);
    expect([isOtherClass("10A", "10B PHSC"), isOtherClass("10A", "Key L"), isOtherClass("10A", "Grade 10 A")]).toEqual([true, false, false]);
  });

  it("is for next year from November on", () => {
    expect([schoolYear("2026-10-31"), schoolYear("2026-11-01"), schoolYear("2027-01-12")]).toEqual(["2026", "2027", "2027"]);
  });
});
