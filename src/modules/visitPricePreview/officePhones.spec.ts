import { officePhones } from './receiptRedesign';
describe('officePhones', () => {
  it('one number, with or without a hyphen', () => {
    expect(officePhones('02125015015')).toEqual(['02125015015']);
    expect(officePhones('021-22334455')).toEqual(['02122334455']);
    expect(officePhones('۰۲۱۲۵۰۱۵۰۱۵')).toEqual(['02125015015']);
  });
  it('two numbers', () => {
    expect(officePhones('02122334455 - 09121234567')).toEqual(['02122334455', '09121234567']);
    expect(officePhones('02122334455، 09121234567')).toEqual(['02122334455', '09121234567']);
    expect(officePhones('02122334455 و 09121234567')).toEqual(['02122334455', '09121234567']);
    expect(officePhones('02122334455/02122334456')).toEqual(['02122334455', '02122334456']);
  });
  it('nothing dialable', () => {
    expect(officePhones(undefined)).toEqual([]);
    expect(officePhones('')).toEqual([]);
    expect(officePhones('ندارد')).toEqual([]);
  });
});
