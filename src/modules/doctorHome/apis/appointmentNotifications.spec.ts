const mockGet = jest.fn();
jest.mock('axios', () => ({ create: () => ({ get: (...args: unknown[]) => mockGet(...args), post: jest.fn() }) }));

import { defaultTokens, saveSmsRule, withRequiredTokens } from './appointmentNotifications';

beforeEach(() => {
  mockGet.mockReset();
  mockGet.mockResolvedValue({ data: { message: 'successful' } });
});

test("a patient's text starts with the doctor's name and the tracking code; the doctor's and secretary's do not", () => {
  expect(defaultTokens('patient')).toEqual(['drname', 'patientname', 'refid', 'booktime']);
  expect(defaultTokens('assistant')).toEqual(['patientname', 'booktime']);
  expect(defaultTokens('doctor')).toEqual(['patientname', 'booktime']);
  expect(withRequiredTokens('patient', [])).toEqual(['drname', 'refid']);
});

test("the request itself adds the doctor's name and tracking code to a patient's text, whatever the editor sent", async () => {
  await saveSmsRule({ userId: 7, event: 'submit-book', receiver: 'patient', content: 'x', tokens: ['booktime'] });
  await saveSmsRule({ userId: 7, event: 'submit-book', receiver: 'assistant', content: 'x', tokens: ['booktime'] });
  expect(mockGet.mock.calls[0][1].params.objectofcontent).toBe('["drname","refid","booktime"]');
  expect(mockGet.mock.calls[1][1].params.objectofcontent).toBe('["booktime"]');
});
