import { QueryClient } from '@tanstack/react-query';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { priorDoctorData } from './priorDoctorData';

it('reuses matching profile data across encoded slugs without leaking another doctor', () => {
  const client = new QueryClient();
  client.setQueryData(['profilePiece', 'name', 'پزشک', null, 'پزشک'], { name: 'مریم', family: 'احمدی' });
  expect(priorDoctorData(client, encodeURIComponent('پزشک'), 'name')).toEqual({ name: 'مریم', family: 'احمدی' });
  expect(priorDoctorData(client, 'other', 'name')).toBeUndefined();
  client.clear();
});

it('falls back to the matching cached search result', () => {
  const client = new QueryClient();
  client.setQueryData([ServerStateKeysEnum.Search, 'query'], { search: { result: [{ type: 'doctor', slug: 'doctor', name: 'مریم', display_name: 'مریم احمدی', image: 'doctor.jpg' }] } });
  expect(priorDoctorData(client, 'doctor', 'name')).toEqual({ name: 'مریم', family: 'احمدی' });
  expect(priorDoctorData(client, 'doctor', 'image')).toEqual({ image: 'doctor.jpg' });
  client.clear();
});