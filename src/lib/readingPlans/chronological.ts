/**
 * The whole Bible in the order events happened, by whole chapters.
 *
 * This is BibleMarker's own arrangement, not a published plan. It rests on what the text says about
 * itself: the reigns and years it names, parallel accounts, and the headings of the psalms. Where the
 * text gives no date it follows the traditional setting; docs/specs/reading-plans.md lists those choices.
 *
 * A plan stores only its day count, so moving a chapter here would move the days of plans people have
 * already started. Do not reorder it; a corrected order is a second list under a new scope kind (see the spec).
 */
export const CHRONOLOGICAL_ORDER: readonly string[] = [
  // Beginnings and the patriarchs
  'Gen 1-11', 'Job 1-42', 'Gen 12-50',

  // Exodus, wilderness and conquest
  'Exod 1-40', 'Lev 1-27', 'Num 1-14', 'Ps 90-91', 'Num 15-36', 'Deut 1-34', 'Josh 1-24',

  // The judges, then the family lines from Adam to Saul
  'Judg 1-21', 'Ruth 1-4', '1Chr 1-9',

  // Samuel, Saul and the young David
  '1Sam 1-17', 'Ps 8', 'Ps 19', 'Ps 23', 'Ps 29',
  '1Sam 18-19', 'Ps 59', '1Sam 20-21', 'Ps 56', 'Ps 34', '1Sam 22', 'Ps 142', 'Ps 57', 'Ps 52',
  '1Sam 23', 'Ps 54', 'Ps 11-13', 'Ps 17', 'Ps 31', '1Sam 24', 'Ps 7', 'Ps 35', '1Sam 25', 'Ps 14', 'Ps 53',
  '1Sam 26-27', 'Ps 22', 'Ps 140-141', '1Sam 28-31', '1Chr 10',

  // David's reign
  '2Sam 1-5', '1Chr 11-12', 'Ps 133', 'Ps 101', '1Chr 13-14', '2Sam 6', '1Chr 15-16',
  'Ps 15', 'Ps 24', 'Ps 47', 'Ps 68', 'Ps 122', 'Ps 105-106', 'Ps 93', 'Ps 95-100',
  '2Sam 7', '1Chr 17', 'Ps 2', 'Ps 16', 'Ps 110',
  '2Sam 8', '1Chr 18', 'Ps 60', 'Ps 108', 'Ps 9-10', '2Sam 9-10', '1Chr 19', 'Ps 20-21', 'Ps 124', 'Ps 144',
  '2Sam 11-12', '1Chr 20', 'Ps 51', 'Ps 32', 'Ps 6', 'Ps 38-39',
  '2Sam 13-15', 'Ps 3-5', 'Ps 63', 'Ps 41', 'Ps 55', '2Sam 16-17', 'Ps 25-28', 'Ps 40', 'Ps 58', 'Ps 61-62', 'Ps 64',
  '2Sam 18-19', 'Ps 69-70', 'Ps 86', 'Ps 109', 'Ps 143', '2Sam 20-22', 'Ps 18', '2Sam 23-24', '1Chr 21', 'Ps 30',
  '1Chr 22', '1Kgs 1', '1Chr 23-25',
  'Ps 33', 'Ps 36', 'Ps 42-43', 'Ps 49-50', 'Ps 65-67', 'Ps 73', 'Ps 78', 'Ps 81', 'Ps 88', 'Ps 92', 'Ps 94',
  'Ps 103-104', 'Ps 131', 'Ps 138-139', 'Ps 145',
  '1Chr 26-29', 'Ps 37', 'Ps 71', '1Kgs 2',

  // Solomon
  '1Kgs 3', '2Chr 1', 'Ps 72', '1Kgs 4', 'Ps 45', 'Song 1-8', 'Prov 1-24',
  '1Kgs 5', '2Chr 2', '1Kgs 6-7', '2Chr 3-4', 'Ps 127', '1Kgs 8', '2Chr 5-7', 'Ps 132', 'Ps 136', 'Ps 84', 'Ps 87',
  '1Kgs 9', '2Chr 8', '1Kgs 10', '2Chr 9', '1Kgs 11', 'Eccl 1-12',

  // The divided kingdom, to the fall of Samaria
  '1Kgs 12', '2Chr 10-11', '1Kgs 13-14', '2Chr 12-13', '1Kgs 15', '2Chr 14-16', '1Kgs 16', '2Chr 17',
  '1Kgs 17-22', '2Chr 18-19', 'Ps 82', '2Chr 20', 'Ps 83', '2Kgs 1-8', '2Chr 21', '2Kgs 9-10', '2Chr 22',
  '2Kgs 11', '2Chr 23', '2Kgs 12', '2Chr 24', 'Joel 1-3', '2Kgs 13-14', '2Chr 25', 'Jonah 1-4',
  '2Chr 26', 'Amos 1-9', 'Hos 1-14', '2Kgs 15', 'Isa 1-6', '2Chr 27', '2Kgs 16', '2Chr 28', 'Isa 7-12',
  'Mic 1-7', '2Kgs 17', 'Ps 80',

  // Judah alone, to the first exiles
  '2Chr 29-31', 'Prov 25-31', 'Isa 13-35', '2Kgs 18-19', 'Isa 36-37', 'Ps 46', 'Ps 48', 'Ps 75-76',
  '2Kgs 20', 'Isa 38-39', '2Chr 32', 'Isa 40-66', '2Kgs 21', '2Chr 33', 'Nah 1-3', 'Zeph 1-3', 'Jer 1-6',
  '2Kgs 22', '2Chr 34', '2Kgs 23', '2Chr 35', 'Jer 26', 'Jer 7-10', 'Hab 1-3', 'Jer 11-20',
  'Jer 25', 'Jer 46-47', 'Jer 36', 'Jer 45', 'Dan 1-2', 'Jer 35', 'Jer 22', '2Kgs 24',

  // The fall of Jerusalem and the exile
  'Jer 23-24', 'Jer 29', 'Jer 48-49', 'Jer 27-28', 'Jer 50-51', 'Ezek 1-24',
  'Jer 21', 'Jer 34', 'Jer 37', 'Jer 30-33', 'Jer 38', 'Ezek 29-31', 'Jer 39', '2Kgs 25', 'Jer 52',
  'Ps 74', 'Ps 79', 'Ps 89', 'Lam 1-5', 'Obad 1', 'Jer 40-44', 'Ezek 25-28', 'Ezek 32-39',
  'Dan 3', 'Ps 44', 'Ps 77', 'Ps 102', 'Ps 137', 'Ezek 40-48', 'Dan 4', 'Dan 7-8', 'Dan 5-6', 'Dan 9',

  // The return
  '2Chr 36', 'Ezra 1-2', 'Ps 126', 'Ps 85', 'Ps 107', 'Ezra 3', 'Dan 10-12', 'Ezra 4-5', 'Hag 1-2', 'Zech 1-8',
  'Ezra 6', 'Ps 111-118', 'Ps 135', 'Zech 9-14', 'Esth 1-10', 'Ezra 7-8',
  'Ps 120-121', 'Ps 123', 'Ps 125', 'Ps 128-130', 'Ps 134', 'Ezra 9-10',
  'Neh 1-8', 'Ps 1', 'Ps 119', 'Neh 9-12', 'Ps 146-150', 'Neh 13', 'Mal 1-4',

  // The life of Jesus
  'Luke 1', 'Matt 1', 'Luke 2', 'Matt 2', 'Luke 3', 'Matt 3-4', 'John 1-4', 'Luke 4', 'Mark 1', 'Luke 5', 'Mark 2',
  'John 5', 'Mark 3', 'Luke 6', 'Matt 5-8', 'Luke 7', 'Matt 11-13', 'Mark 4', 'Luke 8', 'Mark 5', 'Matt 9-10',
  'Mark 6', 'Matt 14', 'John 6', 'Matt 15', 'Mark 7', 'Matt 16', 'Mark 8', 'Matt 17', 'Mark 9', 'Luke 9', 'Matt 18',
  'John 7-10', 'Luke 10-16', 'John 11', 'Luke 17-18', 'Matt 19-20', 'Mark 10', 'Luke 19', 'John 12',
  'Matt 21', 'Mark 11', 'Matt 22', 'Mark 12', 'Luke 20', 'Matt 23', 'Mark 13', 'Luke 21', 'Matt 24-25',
  'Matt 26', 'Mark 14', 'Luke 22', 'John 13-18', 'Matt 27', 'Mark 15', 'Luke 23', 'John 19',
  'Matt 28', 'Mark 16', 'Luke 24', 'John 20-21',

  // The early church and the letters
  'Acts 1-12', 'Jas 1-5', 'Acts 13-14', 'Gal 1-6', 'Acts 15-18', '1Thess 1-5', '2Thess 1-3', 'Acts 19',
  '1Cor 1-16', '2Cor 1-13', 'Rom 1-16', 'Acts 20-28', 'Col 1-4', 'Phlm 1', 'Eph 1-6', 'Phil 1-4',
  '1Tim 1-6', 'Titus 1-3', '1Pet 1-5', 'Heb 1-13', '2Tim 1-4', '2Pet 1-3', 'Jude 1',
  '1John 1-5', '2John 1', '3John 1', 'Rev 1-22',
];
