import Error from 'next/error';
import { Smart404Gate } from '@/modules/smart404/Smart404Gate';

const CustomErrorComponent = (props: any) => {
  return (
    <Smart404Gate statusCode={props.statusCode} withLayout>
      <Error statusCode={props.statusCode} />
    </Smart404Gate>
  );
};

CustomErrorComponent.getInitialProps = async (contextData: any) => {
  return Error.getInitialProps(contextData);
};

export default CustomErrorComponent;
