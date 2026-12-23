import { careDrafts, readCareDate } from '../care-scan';

describe('vet note review', () => {
  it.each([
    ['Return for review on 12 February 2027', '2027-02-12'],
    ['2028-02-29', '2028-02-29'], ['24/03/2027', '2027-03-24'],
    ['4 Oct 2027', '2027-10-04'], ['2027-02-29', ''], ['03/04/2027', ''],
    ['19/08/27', ''], ['31 April 2027', ''], ['next week', ''],
    ['2027-03-17 or 18 March 2027', ''],
  ])('reads %s without guessing', (line, expected) => expect(readCareDate(line)).toBe(expected));

  it('retains the recognised line and separates tasks', () => {
    const source = 'Next vaccination due 15/03/2027';
    expect(careDrafts([source, source, 'Follow up 06/07/2027'].join('\n'))).toEqual([
      { title: 'Vaccination follow-up', date: '2027-03-15', source },
      { title: 'Vet follow-up', date: '', source: 'Follow up 06/07/2027' },
    ]);
  });

  it('ignores unrelated dates, medication and negated instructions', () => {
    expect(careDrafts('DOB 2019-01-11\nNo follow up 2027-02-04\nNext dose 10mg 2027-04-16\nVaccination given 14/03/2026\nAppointment cancelled 2027-04-16')).toEqual([]);
  });
});
