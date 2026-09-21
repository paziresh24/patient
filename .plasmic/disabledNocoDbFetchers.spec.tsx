import React from 'react';
import { render } from '@testing-library/react';
import RateDetail from './RateDetail';
import ExternalRate from './ExternalRate';
import ReviewExternalRate from './ReviewExternalRate';

jest.mock('./plasmic/ravi_r_r/PlasmicRateDetail', () => ({
  PlasmicRateDetail: () => {
    throw new Error('PlasmicRateDetail must not mount (centers_rate)');
  },
}));

jest.mock('./plasmic/ravi_r_r/PlasmicExternalRate', () => ({
  PlasmicExternalRate: () => {
    throw new Error('PlasmicExternalRate must not mount (external_rate / rate?where=)');
  },
}));

jest.mock('./plasmic/ravi_r_r/PlasmicReviewExternalRate', () => ({
  PlasmicReviewExternalRate: () => {
    throw new Error('PlasmicReviewExternalRate must not mount');
  },
}));

describe('disabled Plasmic NocoDB rate fetchers', () => {
  it('RateDetail renders nothing', () => {
    const { container } = render(<RateDetail slug="دکتر-تست" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('ExternalRate renders nothing', () => {
    const { container } = render(<ExternalRate doctorSlug="دکتر-تست" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('ReviewExternalRate renders nothing', () => {
    const { container } = render(<ReviewExternalRate doctorSlug="دکتر-تست" />);
    expect(container).toBeEmptyDOMElement();
  });
});
