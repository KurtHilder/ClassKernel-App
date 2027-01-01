import { describe, expect, it } from "vitest";
import { ListSheet, joined, readTables, studentsIn } from "./classList";
import { Columns, swapped, withField } from "./listColumns";
import { rowsOfText } from "./listFile";
import { fullKey } from "./names";

// All names are made up.

const read = (list: string | ListSheet[], fileName = "", known: string[] = []) => {
  const tables = readTables(typeof list === "string" ? [{ name: "", rows: rowsOfText(list) }] : list, fileName, new Set(known.map((n) => fullKey({ last: n.split(", ")[0], first: n.split(", ")[1] }))));
  const { classes, leftOut, isOwn } = studentsIn(tables);
  return { ...tables, classes, isOwn, leftOut: [...tables.leftOut, ...leftOut] };
};
/** "10A: Baker, Ben 20451 M; Clark, Jane | 10B: Naidoo, Liam", with "–" for a class without a name. */
const found = (list: string | ListSheet[], fileName = "", known: string[] = []) =>
  read(list, fileName, known)
    .classes.map((c) => `${c.title || "–"}: ${c.students.map((s) => [`${s.last}, ${s.first}`.trim(), s.adamNo, s.gender].filter(Boolean).join(" ")).join("; ")}`)
    .join(" | ");
const leftOut = (list: string | ListSheet[]) => read(list).leftOut.map((l) => `${l.text} (${l.where}) ${l.why}`);

describe("names by themselves", () => {
  it.each([
    ["a surname in front", "Baker, Ben\nvan der Merwe, Pieter\nNaidoo, Liam", "–: Baker, Ben; van der Merwe, Pieter; Naidoo, Liam"],
    ["the first name in front", "Ben Baker\nPieter van der Merwe\nLiam Naidoo", "–: Baker, Ben; van der Merwe, Pieter; Naidoo, Liam"],
    // Without a comma, a list in the order of the alphabet says which are the surnames.
    ["surnames in order", "Adams Lwandile\nBotha Tshiamo\nDlamini Olwethu\nGovender Sashin\nKhumalo Mvelo", "–: Adams, Lwandile; Botha, Tshiamo; Dlamini, Olwethu; Govender, Sashin; Khumalo, Mvelo"],
    ["surnames in capitals", "ADAMS Liam\nDE VILLIERS Aiden\nEL AMIN Ethan", "–: Adams, Liam; de Villiers, Aiden; El Amin, Ethan"],
    ["all in capitals", "ADAMS, LIAM\nVAN DER MERWE, PIETER JOHANNES\nO'REILLY, ZOË", "–: Adams, Liam; van der Merwe, Pieter Johannes; O'Reilly, Zoë"],
    ["all in small letters", "baker ben\nvan der merwe pieter\nnaidoo liam", "–: Baker, Ben; van der Merwe, Pieter; Naidoo, Liam"],
    ["numbered", "1. Baker, Ben\n2. Clark, Jane\n3. du Toit, Jean Pierre", "–: Baker, Ben; Clark, Jane; du Toit, Jean Pierre"],
    ["numbered by Word", "1.\tBaker Ben\n2.\tClark Jane\n3.\tvan der Merwe Pieter", "–: Baker, Ben; Clark, Jane; van der Merwe, Pieter"],
    ["on one line", "Ben Baker, Liam Naidoo, Thabo Mokoena", "–: Baker, Ben; Naidoo, Liam; Mokoena, Thabo"],
    ["one student", "Ben Baker", "–: Baker, Ben"],
    ["initials", "Baker, B\nClark, J.\nvan der Merwe, PJ", "–: Baker, B; Clark, J.; van der Merwe, PJ"],
    ["with marks and remarks behind them", "Baker, Ben *\nClark, Jane\nBotha, Johannes (JP)", "–: Baker, Ben; Clark, Jane; Botha, JP"],
    ["those that an e-mail went to", "Ben Baker <ben@example.com>; Liam Naidoo <liam@example.com>", "–: Baker, Ben; Naidoo, Liam"],
    ["with commas and no spaces", "Baker,Ben\nClark,Jane\nNaidoo,Liam", "–: Baker, Ben; Clark, Jane; Naidoo, Liam"],
    ["a comma forgotten", "Baker, Ben\nClark, Jane\nNaidoo Kavish", "–: Baker, Ben; Clark, Jane; Naidoo, Kavish"],
    ["surnames that are words as well", "Page, Oliver\nBest, George\nHouse, Mark\nEnglish, Tom\nAdam, Smith", "–: Page, Oliver; Best, George; House, Mark; English, Tom; Adam, Smith"],
  ])("%s", (_, text, out) => expect(found(text)).toBe(out));

  it("knows which is the surname from the students who are there already", () => {
    const text = "Thomas James\nMartin Paul\nHenry Oscar";
    expect(found(text, "", ["Thomas, James", "Henry, Oscar"])).toBe("–: Thomas, James; Martin, Paul; Henry, Oscar");
    expect(found(text, "", ["James, Thomas", "Oscar, Henry"])).toBe("–: James, Thomas; Paul, Martin; Oscar, Henry");
    // It's a guess without them, and says so.
    expect(read("James Thomas").layouts[0].isSure).toBe(false);
    expect(read("James, Thomas").layouts[0].isSure).toBe(true);
    const isSure = (text: string) => read(text).layouts[0].isSure;
    expect(["Ben Baker", "Kavish Naidoo", "Baker, Ben\nClark, Jane\nNaidoo Kavish", "Baker, Ben\nClark, Jane\nThabo Moyo"].map(isSure)).toEqual([true, false, true, false]);
  });
});

describe("whole rows, copied or typed", () => {
  it.each([
    ["two columns", "Baker\tBen\nClark\tJane\nvan der Merwe\tPieter", "–: Baker, Ben; Clark, Jane; van der Merwe, Pieter"],
    ["a number, the Adam number, both names and the gender", "1\t20451\tBaker\tBen\tM\n2\t20458\tClark\tJane\tF", "–: Baker, Ben 20451 M; Clark, Jane 20458 F"],
    ["the Adam number in front of the name", "20451 Baker Ben\n20458 Clark Jane\n20465 van der Merwe Pieter", "–: Baker, Ben 20451; Clark, Jane 20458; van der Merwe, Pieter 20465"],
    ["lined up with spaces", "Baker          Ben        20451\nvan der Merwe  Pieter     20458\nNaidoo         Liam       20465", "–: Baker, Ben 20451; van der Merwe, Pieter 20458; Naidoo, Liam 20465"],
    ["the class behind the name", "Baker, Ben (10A)\nClark, Jane (10A)\nNaidoo, Liam (10B)", "10A: Baker, Ben; Clark, Jane | 10B: Naidoo, Liam"],
    ["the class and the number behind the name", "Baker, Ben 10A 20451\nClark, Jane 10B 20458", "10A: Baker, Ben 20451 | 10B: Clark, Jane 20458"],
    ["a house next to the names", "20451\tBaker\tBen\tRed\n20458\tClark\tJane\tBlue\n20465\tDube\tSipho\tRed\n20472\tNaidoo\tLiam\tRed\n20480\tSmith\tAnn\tBlue", "–: Baker, Ben 20451; Clark, Jane 20458; Dube, Sipho 20465; Naidoo, Liam 20472; Smith, Ann 20480"],
    [
      "a line for each of their tests",
      ["Baker\tBen", "Clark\tJane"].flatMap((name) => ["45", "52", "61", "48"].map((mark) => `${name}\t${mark}`)).join("\n"),
      "–: Baker, Ben; Clark, Jane",
    ],
    [
      "copied from a PDF, all in one",
      "10A PHSC\nTeacher: Mr P. Reed Pupils: 3\n# Admin No. Surname Preferred Name Gender Register Class\n1 20451 Adams Liam Male 10C\n2 20458 de Villiers Aiden Male 10C\n3 20465 El Amin Ethan Female 10B",
      "10A PHSC: Adams, Liam 20451 M; de Villiers, Aiden 20458 M; El Amin, Ethan 20465 F",
    ],
  ])("%s", (_, text, out) => expect(found(text)).toBe(out));
});

describe("headings", () => {
  const two = "–: Baker, Ben; Clark, Jane";
  it.each([
    ["Surname, Name", "Surname\tName\nBaker\tBen\nClark\tJane", two],
    ["First name, Last name", "First name\tLast name\nBen\tBaker\nJane\tClark", two],
    ["Learner's Name, Learner's Surname", "No.\tLearner's Name\tLearner's Surname\n1\tBen\tBaker\n2\tJane\tClark", two],
    ["Learner Surname, and columns that aren't kept", "Learner Surname\tLearner Name\tDOB\tCell\nBaker\tBen\t2010-01-04\t082 123 4567\nClark\tJane\t2010-05-06\t083 123 4567", two],
    ["what they're called, before all of their first names", "Surname\tFull First Names\tPreferred Name\nBaker\tBenjamin James\tBen\nClark\tJane Mary\tJane", two],
    ["the first names where nothing else is given", "Surname\tFull names\tKnown as\nBaker\tBenjamin James\tBen\nClark\tJane Mary\t-\nDube\tSipho\t", "–: Baker, Ben; Clark, Jane Mary; Dube, Sipho"],
    ["Surname and Name", "Surname and Name\nXaba Olwethu\nMvelo Sizwe", "–: Xaba, Olwethu; Mvelo, Sizwe"],
    ["Name and Surname", "Name and Surname\nOlwethu Xaba\nSizwe Mvelo", "–: Xaba, Olwethu; Mvelo, Sizwe"],
    ["Afrikaans", "Van\tNaam\tGeslag\tKlas\nBaker\tBen\tM\t10A\nClark\tJane\tV\t10A", "10A: Baker, Ben M; Clark, Jane F"],
    ["two languages", "Surname / Van\tName / Naam\tClass / Klas\tGender / Geslag\nBaker\tBen\t10A\tM\nClark\tJane\t10A\tV", "10A: Baker, Ben M; Clark, Jane F"],
    ["ADAM's own", "pupil_admin,pupil_lastname,pupil_firstname,pupil_fullfirst,pupil_gender,#pupil_grade\n20451,Baker,Ben,Benjamin James,Male,10\n20458,Clark,Jane,Jane Mary,Female,10", "–: Baker, Ben 20451 M; Clark, Jane 20458 F"],
    ["ID, for the number that the school gives", "ID\tSurname\tName\n20451\tBaker\tBen\n20458\tClark\tJane", "–: Baker, Ben 20451; Clark, Jane 20458"],
    ["never an ID number", "Surname;First names;ID number\nBaker;Ben;0801015009087\nClark;Jane;0802025009087", two],
    ["none for the numbers", "\tSurname\tName\n20451\tBaker\tBen\n20458\tClark\tJane", "–: Baker, Ben 20451; Clark, Jane 20458"],
    ["none that's known for the names", "Adm no\tGender\tAchternaam en voornaam\n20451\tM\tBaker Ben\n20458\tF\tvan Zyl Jane", "–: Baker, Ben 20451 M; van Zyl, Jane 20458 F"],
    ["again on every page", "Surname\tName\tNo\nBaker\tBen\t20451\nSurname\tName\tNo\nClark\tJane\t20458", "–: Baker, Ben 20451; Clark, Jane 20458"],
    ["Name, with a test next to it", "10A\nName\tPhys /50\nBen Baker\t34\nJane Clark\t40", "10A: Baker, Ben; Clark, Jane"],
  ])("%s", (_, text, out) => expect(found(text)).toBe(out));

  it("isn't a heading only because a surname is a word", () => {
    const text = "Surname\tName\tAdam no\tNotes\nPage\tOliver\t20451\tx\nHouse\tMark\t20453\tx\nChild\tLee\t20454\tx\nVan\tPieter\t\t\nTeacher\tMr Reed\t\t";
    expect(found(text)).toBe("–: Page, Oliver 20451; House, Mark 20453; Child, Lee 20454; Van, Pieter");
    expect(leftOut(text)).toEqual(["Teacher Mr Reed (row 6) isn't a student"]);
  });
});

describe("classes on a list", () => {
  const both = "10A: Baker, Ben; Clark, Jane | 10B: Naidoo, Liam; Smith, Ann";
  it.each([
    ["a title above each", "10A\nBaker, Ben\nClark, Jane\n\n10B\nNaidoo, Liam\nSmith, Ann", both],
    ["a title in the table", "Surname\tName\n10A\nBaker\tBen\nClark\tJane\n10B\nNaidoo\tLiam\nSmith\tAnn", both],
    ["a title and headings for each", "10A\nSurname\tName\nBaker\tBen\nClark\tJane\n\n10B\nSurname\tName\nNaidoo\tLiam\nSmith\tAnn", both],
    ["next to each other", "10A\t10B\nBaker, Ben\tNaidoo, Liam\nClark, Jane\tSmith, Ann", both],
    ["next to each other, with headings", "10A\t\t10B\t\nSurname\tName\tSurname\tName\nBaker\tBen\tNaidoo\tLiam\nClark\tJane\tSmith\tAnn", both],
    ["a column for it", "Class,Surname,Name\n10A,Baker,Ben\n10B,Naidoo,Liam\n10A,Clark,Jane\n10B,Smith,Ann", both],
    ["only at the first of each", "Class\tSurname\tName\n10A\tBaker\tBen\n\tClark\tJane\n\tDube\tSipho\n10B\tNaidoo\tLiam\n\tSmith\tAnn\n\tZulu\tThemba", "10A: Baker, Ben; Clark, Jane; Dube, Sipho | 10B: Naidoo, Liam; Smith, Ann; Zulu, Themba"],
    ["the grade in another column", "Surname\tName\tGrade\tClass\nBaker\tBen\t10\tA\nClark\tJane\t10\tB", "10A: Baker, Ben | 10B: Clark, Jane"],
    ["a title for all of them", "Grade 10 Physical Sciences 2027\nSurname\tName\tClass\nBaker\tBen\t10A\nClark\tJane\t10B", "10A: Baker, Ben | 10B: Clark, Jane"],
    // The class that they're registered in is another one, if the list has the class's name.
    ["the register class", "10 PHSC\nSurname\tName\tReg Class\nBaker\tBen\t10A\nClark\tJane\t10B", "10 PHSC: Baker, Ben; Clark, Jane"],
    ["the register class, with nothing else to go by", "Surname\tName\tReg Class\nBaker\tBen\t10A\nClark\tJane\t10B", "10A: Baker, Ben | 10B: Clark, Jane"],
    ["the same one written in two ways", "Class,Surname,Name\nGrade 10 A,Baker,Ben\n10a,Clark,Jane", "Grade 10 A: Baker, Ben; Clark, Jane"],
  ])("%s", (_, text, out) => expect(found(text)).toBe(out));

  it("takes the name of the file when the list has none", () => {
    expect(found("Baker, Ben\nClark, Jane", "Class_list_10A.csv")).toBe("10A: Baker, Ben; Clark, Jane");
    expect(found("Baker, Ben\nClark, Jane", "Book1.xlsx")).toBe("–: Baker, Ben; Clark, Jane");
    expect(found("10B\nBaker, Ben\nClark, Jane", "10A.xlsx")).toBe("10B: Baker, Ben; Clark, Jane");
  });
});

describe("what isn't a student", () => {
  it("says which lines it left out, and why", () => {
    expect(leftOut("Surname\tName\nBaker\tBen\nClark\tJane\nTotal: 2\t\nBoys\t1")).toEqual(["Total: 2 (row 4) isn't a student", "Boys 1 (row 5) isn't a student"]);
    expect(leftOut("Baker, Ben\nClark, Jane\nBaker, Ben")).toEqual(["Baker, Ben (row 3) is on the list twice"]);
    expect(leftOut("Surname\tName\tAdam no\nBaker\tBen\t20451\n\t\t20458")).toEqual(["20458 (row 3) isn't a student"]);
  });

  it("leaves out averages, whatever they look like", () => {
    const marks = "Surname\tName\tTest 1\tTest 2\nBaker\tBen\t23\t9\nClark\tJane\t30\t12\nAverage\t\t42.5\t10.5\nMaximum\t\t30\t12";
    expect(found(marks)).toBe("–: Baker, Ben; Clark, Jane");
    expect(leftOut(marks)).toHaveLength(2);
  });

  it("finds the names in an e-mail, without the ones who wrote it", () => {
    const mail = "Hi Sam\n\nHere is the new class list for 10A:\n\nBaker, Ben\nClark, Jane\nvan der Merwe, Pieter\n\nKind regards\nSarah Jacobs\nAcademic office";
    expect(found(mail)).toBe("10A: Baker, Ben; Clark, Jane; van der Merwe, Pieter");
    expect(found("Dear Sam\nPlease see the attached list.\nKind regards")).toBe("");
  });

  it("doesn't take the teacher above a list for a student", () => {
    expect(found("P Reed\n10A PHSC\nBaker, Ben\nClark, Jane")).toBe("10A PHSC: Baker, Ben; Clark, Jane");
  });

  it("keeps a student who has just one name", () => {
    expect(found("Surname\tName\tClass\nBaker\tBen\t10A\nMadonna\t\t10A")).toBe("10A: Baker, Ben; Madonna,");
  });
});

describe("tabs and pages", () => {
  const HEAD = ["Adam No", "Surname", "Preferred Name", "Gender", "", ""];
  const tab = (name: string, ...rows: string[][]): ListSheet => ({ name, rows: [HEAD, ...rows] });

  it("has a class on every tab", () => {
    const sheets = [tab("10A PHSC", ["20451", "Baker", "Ben", "Male"]), tab("11B PHSC", ["20301", "Clark", "Jane", "Female"]), { name: "Sheet3", rows: [] }];
    expect(found(sheets)).toBe("10A PHSC: Baker, Ben 20451 M | 11B PHSC: Clark, Jane 20301 F");
    expect(read(sheets).layouts).toHaveLength(1); // put right for one, it's right for all
  });

  it("goes on from page to page, also without headings", () => {
    const page = (name: string, ...rows: string[][]): ListSheet => ({ name, rows, isPage: true });
    const first = page("Page 1", ["10A PHSC", "", ""], ["No", "Surname", "Name"], ["20451", "Baker", "Ben"], ["20452", "Botha", "Jan"], ["Page 1 of 2", "", ""]);
    expect(found([first, page("Page 2", ["20458", "Clark", "Jane"], ["Page 2 of 2", "", ""])])).toBe("10A PHSC: Baker, Ben 20451; Botha, Jan 20452; Clark, Jane 20458");
    expect(found([first, page("Page 2", ["10B PHSC", "", ""], ["No", "Surname", "Name"], ["20458", "Clark", "Jane"])])).toBe("10A PHSC: Baker, Ben 20451; Botha, Jan 20452 | 10B PHSC: Clark, Jane 20458");
  });

  it("isn't taken in by a tab that explains the others", () => {
    const sheets = [{ name: "About", rows: [["Exported for the science department"], ["Ask the office for help"]] }, tab("10A", ["20451", "Baker", "Ben", "Male"])];
    expect(found(sheets)).toBe("10A: Baker, Ben 20451 M");
    expect(leftOut(sheets)).toEqual(["Exported for the science department (About) isn't a class list"]);
  });
});

describe("ClassKernel's own workbook", () => {
  it("is read as it is: ids, details of the classes, and names just as they're written", () => {
    const { classes, isOwn } = read([
      { name: "Students", rows: [["Class", "Surname", "Name", "Adam number", "Gender", "Flags", "Notes", "Student ID"], ["10A", "MACDONALD", "ann (Annie)", "", "Female", "SEN, Medical", "", "s-1"]] },
      { name: "Classes", rows: [["Class", "Grade", "Subject", "Room"], ["10A", "10", "Physical Sciences", "M6"], ["10B", "10", "", ""]] },
      { name: "About", rows: [["Class", "Leave it as it is."]] },
    ]);
    expect(isOwn).toBe(true);
    expect(classes).toMatchObject([
      { title: "10A", grade: "10", subject: "Physical Sciences", room: "M6", students: [{ last: "MACDONALD", first: "ann (Annie)", gender: "F", flags: "SEN;Medical", id: "s-1" }] },
      { title: "10B", grade: "10", students: [] },
    ]);
  });
});

describe("putting the columns right", () => {
  it("reads the same lines another way, and they keep their keys", () => {
    const tables = readTables([{ name: "", rows: rowsOfText("James\tThomas\nOscar\tHenry") }]);
    const before = studentsIn(tables).classes[0].students;
    const [layout] = tables.layouts;
    const after = studentsIn({ ...tables, layouts: [{ ...layout, fields: ["first", "last"] }] }).classes[0].students;
    expect(before.map((s) => s.last)).toEqual(["James", "Oscar"]);
    expect(after.map((s) => s.last)).toEqual(["Thomas", "Henry"]);
    expect(after.map((s) => s.key)).toEqual(before.map((s) => s.key));
  });

  const { layouts } = readTables([{ name: "", rows: rowsOfText("Smit\tAnn\t20451\nNel\tJan\t20452\nKok\tPiet\t20453") }]);
  const names = (patch: Partial<Columns>) => studentsIn({ layouts: [{ ...layouts[0], ...patch }], details: [] }).classes[0]?.students.map((s) => `${s.last}, ${s.first}`);

  it("turns the names round", () => {
    const turned = swapped(layouts[0]);
    expect(names(turned)).toEqual(["Ann, Smit", "Jan, Nel", "Piet, Kok"]);
    expect(names(swapped({ ...layouts[0], ...turned }))).toEqual(["Smit, Ann", "Nel, Jan", "Kok, Piet"]);
    const [whole] = readTables([{ name: "", rows: [["Ann Smit"]] }]).layouts;
    expect(studentsIn({ layouts: [{ ...whole, ...swapped({ ...whole, order: "last-first" }) }], details: [] }).classes[0].students).toMatchObject([{ first: "Ann", last: "Smit" }]);
  });

  it("lets a column hold something else", () => {
    expect(layouts[0].fields).toEqual(["last", "first", "adam"]);
    // The one that held it takes over.
    expect(withField(layouts[0], 0, "first").fields).toEqual(["first", "last", "adam"]);
    expect(withField(layouts[0], 1, "").fields).toEqual(["last", "", "adam"]);
    // A name is in one column, or in two.
    const whole = withField(layouts[0], 0, "name");
    expect(whole.fields).toEqual(["name", "", "adam"]);
    expect(withField({ ...layouts[0], ...whole }, 1, "first").fields).toEqual(["", "first", "adam"]);
    expect(withField({ ...layouts[0], isSure: false }, 2, "").isSure).toBe(false);
    expect(withField({ ...layouts[0], isSure: false }, 1, "").isSure).toBe(true);
  });
});

describe("several files", () => {
  const file = (name: string, text: string) => ({ name, read: readTables([{ name: "", rows: rowsOfText(text) }], name) });

  it("are one list, each with the class that its name gives", () => {
    const all = joined([file("10A.csv", "Surname,Name\nBaker,Ben\nTotal: 1"), file("10B.csv", "Surname,Name\nClark,Jane"), file("11C.csv", "Name\nDube Sipho")]);
    const { classes } = studentsIn(all);
    expect(classes.map((c) => [c.title, ...c.students.map((s) => `${s.key} ${s.first} ${s.last}`)])).toEqual([
      ["10A", "0.0 Ben Baker"],
      ["10B", "1.0 Jane Clark"],
      ["11C", "2.0 Sipho Dube"],
    ]);
    // What's put right for one is right for all with the same columns.
    expect(all.layouts.map((l) => l.tables.length)).toEqual([2, 1]);
    expect(all.leftOut).toMatchObject([{ text: "Total: 1", where: "10A.csv, row 3" }]);
  });

  it("bring a class together that goes on in the next one", () => {
    const { classes } = studentsIn(joined([file("Class list 10A.csv", "Surname,Name\nBaker,Ben"), file("10A.csv", "Surname,Name\nBaker,Ben\nClark,Jane")]));
    expect(classes.map((c) => c.students.map((s) => s.last))).toEqual([["Baker", "Clark"]]);
  });
});
