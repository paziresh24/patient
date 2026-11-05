import { render, screen } from '@testing-library/react';

import Rate from './rate';

const raviLink =
  'https://ravi-front-ravi.p24cloud.ir/ravi/v2/survay/office?user_id=2123019&book_id=book-1&server_id=1&doctor_slug=dr-test&center_id=123';

describe('Rate', () => {
  it('links to the Ravi survey and shows ثبت نظر before a review exists', () => {
    render(<Rate link={raviLink} bookId="1" centerId="c1" doctorSlug="test-doctor" />);
    const cta = screen.getByTestId('appointment-review-cta');
    expect(cta).toHaveAttribute('href', raviLink);
    expect(cta).toHaveTextContent('ثبت نظر');
    expect(screen.getByText('برای این نوبت هنوز نظری ثبت نکرده‌اید.')).toBeInTheDocument();
  });

  it('shows ویرایش نظر when the patient already submitted a review', () => {
    render(<Rate link={raviLink} bookId="1" centerId="c1" doctorSlug="test-doctor" hasReviewed />);
    expect(screen.getByTestId('appointment-review-cta')).toHaveTextContent('ویرایش نظر');
    expect(screen.getByText('نظر شما ثبت شده است.')).toBeInTheDocument();
  });

  it('says the doctor was reviewed, and still offers ثبت نظر, when the review is not linked to this appointment', () => {
    render(<Rate link={raviLink} bookId="1" centerId="c1" doctorSlug="test-doctor" hasReviewedDoctor />);
    expect(screen.getByTestId('appointment-review-cta')).toHaveTextContent('ثبت نظر');
    expect(screen.getByText('قبلاً برای این پزشک نظر داده‌اید، اما این نظر به این نوبت وصل نیست.')).toBeInTheDocument();
  });

  it('prefers the appointment review over the doctor review', () => {
    render(<Rate link={raviLink} bookId="1" centerId="c1" doctorSlug="test-doctor" hasReviewed hasReviewedDoctor />);
    expect(screen.getByTestId('appointment-review-cta')).toHaveTextContent('ویرایش نظر');
    expect(screen.getByText('نظر شما ثبت شده است.')).toBeInTheDocument();
  });
});
