import { render, screen } from '@testing-library/react';
import { RoleAvatarFrame, NurseAvatarLabel } from './roleAvatarFrame';

const nurse = { role: 'nurse' as const, fieldKey: 'nursing' as const, fieldLabel: 'پرستاری' };

describe('RoleAvatarFrame', () => {
  it('returns the avatar untouched for anyone who is not a verified nurse', () => {
    render(
      <RoleAvatarFrame role={null}>
        <img alt="a" />
      </RoleAvatarFrame>,
    );
    expect(screen.queryByTestId('role-avatar-frame')).toBeNull();
    expect(screen.queryByTestId('nurse-avatar-label')).toBeNull();
  });

  it('claimed profile: blue ring and one «✓ پرستار» label', () => {
    render(
      <RoleAvatarFrame role={nurse} claimed>
        <img alt="a" />
      </RoleAvatarFrame>,
    );
    expect(screen.getByTestId('role-avatar-frame').className).toContain('border-[#4b92ff]');
    expect(screen.getAllByTestId('nurse-avatar-label')).toHaveLength(1);
    expect(screen.getByTestId('nurse-avatar-label').textContent).toBe('پرستار');
    expect(screen.getByTestId('nurse-avatar-label').querySelector('svg')).not.toBeNull();
  });

  it('unclaimed (bulk) profile: plain border, «پرستار» with no tick', () => {
    render(
      <RoleAvatarFrame role={nurse}>
        <img alt="a" />
      </RoleAvatarFrame>,
    );
    expect(screen.getByTestId('role-avatar-frame').className).not.toContain('border-[#4b92ff]');
    expect(screen.getByTestId('nurse-avatar-label').textContent).toBe('پرستار');
    expect(screen.getByTestId('nurse-avatar-label').querySelector('svg')).toBeNull();
  });

  it('uses the smaller label on the search card', () => {
    render(<NurseAvatarLabel size="sm" />);
    expect(screen.getByTestId('nurse-avatar-label').className).toContain('text-[9.5px]');
  });
});
