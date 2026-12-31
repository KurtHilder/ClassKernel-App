import { describe, expect, it } from "vitest";
import { inOrderShare, mayBeSame, nameKey, orderOfColumns, orderOfNames, splitName, tidyName, withCapitals } from "./names";

const both = ({ last, first }: { last: string; first: string }) => `${last}, ${first}`;
const named = (text: string) => {
  const [last, first = ""] = text.split(", ");
  return { last, first };
};

describe("a whole name in its two parts", () => {
  it.each([
    ["Baker, Ben", "Baker, Ben"],
    ["Baker , Ben", "Baker, Ben"],
    ["1. Baker, Ben", "Baker, Ben"],
    ["12) van der Merwe, Pieter Johannes", "van der Merwe, Pieter Johannes"],
    ["• Naidoo, Liam", "Naidoo, Liam"],
    ["Baker, Benjamin (Ben)", "Baker, Ben"],
    ['Baker, Benjamin "Ben"', "Baker, Ben"],
    ["O'Reilly, Zoë-Ann", "O'Reilly, Zoë-Ann"],
    // Whichever way round the rest of the list is, capitals are the surname.
    ["VAN DER MERWE Pieter", "VAN DER MERWE, Pieter"],
    ["Pieter VAN DER MERWE", "VAN DER MERWE, Pieter"],
    ["Ben BAKER", "BAKER, Ben"],
    ["BAKER Ben James", "BAKER, Ben James"],
  ])("%s", (text, parts) => {
    expect(both(splitName(text, "first-last"))).toBe(parts);
    expect(both(splitName(text, "last-first"))).toBe(parts);
  });

  it.each([
    ["Baker Ben", "Baker, Ben"],
    ["Baker Ben James", "Baker, Ben James"],
    ["van der Merwe Pieter", "van der Merwe, Pieter"],
    ["Van der Merwe Pieter Johannes", "Van der Merwe, Pieter Johannes"],
    ["du Toit Jean Pierre", "du Toit, Jean Pierre"],
    ["Janse van Rensburg Muhammad Zayd", "Janse van Rensburg, Muhammad Zayd"],
    ["Janse van den Berg Jan", "Janse van den Berg, Jan"],
    ["El Amin Ethan", "El Amin, Ethan"],
    ["Smith-Jones Connor", "Smith-Jones, Connor"],
    ["de Villiers", "de, Villiers"],
    ["VAN WYK JAN", "VAN WYK, JAN"],
    ["BAKER JP", "BAKER, JP"],
  ])("%s, with the surname in front", (text, parts) => expect(both(splitName(text, "last-first"))).toBe(parts));

  it.each([
    ["Ben Baker", "Baker, Ben"],
    ["Ben James Baker", "Baker, Ben James"],
    ["Pieter van der Merwe", "van der Merwe, Pieter"],
    ["Jean Pierre du Toit", "du Toit, Jean Pierre"],
    ["Muhammad Zayd Janse van Rensburg", "Janse van Rensburg, Muhammad Zayd"],
    ["Ethan El Amin", "El Amin, Ethan"],
    ["Ben", ", Ben"],
    ["JP BAKER", "BAKER, JP"],
  ])("%s, with the first name in front", (text, parts) => expect(both(splitName(text, "first-last"))).toBe(parts));
});

describe("which way round a list has its names", () => {
  const surnames = ["Adams Lwandile", "Botha Tshiamo", "Dlamini Olwethu", "Govender Sashin", "Khumalo Mvelo", "Mokoena Tebello", "Zulu Kwanele"];
  it("goes by the alphabet", () => {
    expect(orderOfNames(surnames)).toBeGreaterThan(0);
    expect(orderOfNames(surnames.map((n) => n.split(" ").reverse().join(" ")))).toBeLessThan(0);
  });
  it("goes by first names that it knows, and by the small words of a surname", () => {
    expect(orderOfNames(["Smith Ben", "Adams Liam", "Khumalo Thabo"])).toBeGreaterThan(0);
    expect(orderOfNames(["Ben Smith", "Liam Adams", "Thabo Khumalo"])).toBeLessThan(0);
    expect(orderOfNames(["van Wyk Tiaan"])).toBeGreaterThan(0);
    expect(orderOfNames(["Jurie van Wyk"])).toBeLessThan(0);
    expect(orderOfNames(["Janse van Rensburg Jurie"])).toBeGreaterThanOrEqual(0);
  });
  it("goes by students who are there already", () => {
    expect(orderOfNames(["Xaba Olwethu"], new Set(["xaba,olwethu"]))).toBeGreaterThan(0);
    expect(orderOfNames(["Olwethu Xaba"], new Set(["xaba,olwethu"]))).toBeLessThan(0);
  });
  it("doesn't know when nothing shows it", () => {
    expect(orderOfNames(["Xaba Olwethu", "Olwethu Mvelo"])).toBe(0);
    expect(orderOfNames(["Baker, Ben"])).toBe(0);
  });
  it("tells two columns apart", () => {
    const [last, first] = [["Adams", "du Toit", "Naidoo", "van Wyk"], ["Liam", "Jean Pierre", "Rahul", "Tiaan"]];
    expect(orderOfColumns(last, first)).toBeGreaterThan(0);
    expect(orderOfColumns(first, last)).toBeLessThan(0);
    expect(orderOfColumns(["XABA", "MVELO"], ["Olwethu", "Sizwe"])).toBeGreaterThan(0);
    expect(orderOfColumns(["Olwethu"], ["Xaba"])).toBe(0);
  });
  it("counts how much of a list is in order", () => {
    expect(inOrderShare(["a", "b", "c"])).toBe(1);
    expect(inOrderShare(["c", "b", "a"])).toBe(0);
    expect(inOrderShare(["a"])).toBe(0);
  });
});

it.each([
  ["VAN DER MERWE", "van der Merwe"],
  ["DU TOIT", "du Toit"],
  ["O'REILLY", "O'Reilly"],
  ["SMITH-JONES", "Smith-Jones"],
  ["MCKENZIE", "McKenzie"],
  ["EL AMIN", "El Amin"],
  ["JANSE VAN RENSBURG", "Janse van Rensburg"],
  ["ZOË", "Zoë"],
  ["JP", "JP"],
  ["BO", "Bo"],
  ["ben baker", "Ben Baker"],
  ["Van der Merwe", "Van der Merwe"],
  ["McKenzie", "McKenzie"],
  ["", ""],
])("gives %s its capitals: %s", (typed, wanted) => expect(withCapitals(typed)).toBe(wanted));

it.each([
  ["1. Baker, Ben", "Baker, Ben"],
  ["23 Baker Ben", "Baker Ben"],
  ["- Baker", "Baker"],
  ["  Baker ,  Ben ,", "Baker, Ben"],
  ["20451 Baker", "20451 Baker"],
])("tidies %s", (typed, wanted) => expect(tidyName(typed)).toBe(wanted));

it("compares names without their accents, capitals, spaces and signs", () => {
  expect(nameKey("Zoë-Ann O'Brien")).toBe(nameKey("ZOE ANN OBRIEN"));
  expect(nameKey("Müller")).toBe("muller");
});

describe("two names that can be the same student's", () => {
  it.each([
    ["Baker, Ben", "Baker, Benjamin"],
    ["Baker, B", "Baker, Ben"],
    ["Baker, Ben James", "Baker, Ben"],
    ["Baker, Benjamin James", "Baker, James"],
    ["Mokoena, Thabo", "Mokwena, Thabo"],
    ["van der Merwe, Pieter", "van der Merwe, Peiter"],
    ["Smith, Bill", "Smith, William"],
    ["Botha, Cobus", "Botha, Jacobus"],
    ["Ben, Baker", "Baker, Ben"],
    [", Baker Ben", "Baker, Ben"],
    ["Janse van Rensburg, Jan", "Janse van Rensberg, Jan"],
  ])("%s and %s", (a, b) => {
    expect(mayBeSame(named(a), named(b))).toBe(true);
    expect(mayBeSame(named(b), named(a))).toBe(true);
  });
  it.each([
    ["Baker, Ben", "Baker, Liam"],
    ["Naidoo, Liam", "Naidoo, Kiran"],
    ["Nel, Jan", "Bell, Jan"],
    ["Smith, Ann", "Smith, Dan"],
    ["Botha, Jan", "Boshoff, Jan"],
  ])("not %s and %s", (a, b) => expect(mayBeSame(named(a), named(b))).toBe(false));

  it.each([
    ["Baker, Ben", "Ben, Baker"],
    ["van der Merwe, Pieter", "der Merwe Pieter, Van"],
    ["du Toit, Jean Pierre", "Pierre du Toit, Jean"],
    ["Baker, Ben", "Baker Ben, 20451"],
  ])("%s and %s, as an older version could split it", (a, b) => expect(mayBeSame(named(a), named(b))).toBe(true));
});
