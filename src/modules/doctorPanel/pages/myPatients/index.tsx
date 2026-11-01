import MyPatientsContent from './components/myPatientsContent';
import { MyPatientsProvider } from './myPatientsContext';

/** «مراجعین من» — native port of providers.paziresh24.com/app/my-patients (nelson book-list) */
export const MyPatientsPage = () => (
  <MyPatientsProvider>
    <MyPatientsContent />
  </MyPatientsProvider>
);

export default MyPatientsPage;
