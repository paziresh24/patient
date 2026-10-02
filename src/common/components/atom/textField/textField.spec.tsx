import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import TextField from './textField';

describe('TextField', () => {
  it('links labels and help to distinct fields while retaining external descriptions', () => {
    render(
      <>
        <span id="hint">راهنما</span>
        <TextField label="نام" helperText="نام کامل" aria-describedby="hint" error />
        <TextField label="نام خانوادگی" />
      </>,
    );
    const field = screen.getByRole('textbox', { name: 'نام', exact: true });
    expect(field).toHaveAccessibleDescription('راهنما نام کامل');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field.id).not.toBe(screen.getByRole('textbox', { name: 'نام خانوادگی' }).id);
  });

  it('reveals passwords through a keyboard accessible button without submitting the form', () => {
    const submit = jest.fn();
    const { rerender } = render(
      <form onSubmit={submit}>
        <TextField id="password" label="رمز" type="password" defaultValue="secret" />
      </form>,
    );
    const field = screen.getByLabelText('رمز');
    const button = screen.getByRole('button', { name: 'نمایش رمز عبور' });
    expect(button).toHaveAttribute('type', 'button');
    fireEvent.click(button);
    expect(field).toHaveAttribute('type', 'text');
    expect(field).toHaveValue('secret');
    expect(submit).not.toHaveBeenCalled();
    rerender(<TextField label="رمز" type="password" disabled />);
    expect(screen.getByRole('button', { name: /رمز عبور/ })).toBeDisabled();
  });

  it('keeps multiline refs, user IDs and controlled editing available', () => {
    const ref = createRef<HTMLTextAreaElement>();
    const change = jest.fn();
    render(<TextField id="message" label="پیام" multiLine ref={ref} value="سلام" onChange={change} />);
    const field = screen.getByRole('textbox', { name: 'پیام' });
    expect(ref.current).toBe(field);
    expect(field).toHaveAttribute('id', 'message');
    fireEvent.change(field, { target: { value: 'سلام شما' } });
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('preserves native form values and mobile keyboard hints', () => {
    const { container } = render(
      <form>
        <TextField label="شماره" name="phone" type="tel" inputMode="numeric" autoComplete="tel" defaultValue="09123456789" />
      </form>,
    );
    const field = screen.getByRole('textbox', { name: 'شماره' });
    expect(field).toHaveAttribute('type', 'tel');
    expect(field).toHaveAttribute('inputmode', 'numeric');
    expect(field).toHaveAttribute('autocomplete', 'tel');
    expect(new FormData(container.querySelector('form')!).get('phone')).toBe('09123456789');
  });
});
