import { fireEvent, render } from '@testing-library/react';
import SidebarNav from './sidebarNavV2';

describe('SidebarNav', () => {
  it('closes the sidebar when a nested item is tapped', () => {
    const closeSidebar = jest.fn();
    const { getByText } = render(
      <ul>
        <SidebarNav
          closeSidebar={closeSidebar}
          menu={{
            title: 'برای بیماران',
            sub_menu: [{ title: 'نوبت های من', link: '/patient/appointments' }],
          }}
        />
      </ul>,
    );

    fireEvent.click(getByText('نوبت های من'));

    expect(closeSidebar).toHaveBeenCalledTimes(1);
  });

  it('does not close the sidebar when expanding a group', () => {
    const closeSidebar = jest.fn();
    const { getByText, queryByText } = render(
      <ul>
        <SidebarNav
          closeSidebar={closeSidebar}
          menu={{
            title: 'برای بیماران',
            sub_menu: [
              { title: 'نوبت های من', link: '/patient/appointments' },
              { title: 'سوالات متداول', link: '/faq' },
            ],
          }}
        />
      </ul>,
    );

    fireEvent.click(getByText('برای بیماران'));

    expect(closeSidebar).not.toHaveBeenCalled();
    expect(queryByText('نوبت های من')).toBeTruthy();
  });

  it('shows leaves as links and nested groups as expandable rows, with a «see all» link for the group', () => {
    const { getByText, queryByText } = render(
      <ul>
        <SidebarNav
          closeSidebar={jest.fn()}
          menu={{
            title: 'تخصص‌ها',
            sub_menu: [
              { title: 'پر کاربرد', link: '/top' },
              { title: 'بیهوشی', link: '/s/anesthesia', sub_menu: [{ title: 'اتاق عمل', link: '/s/or' }] },
            ],
          }}
        />
      </ul>,
    );

    fireEvent.click(getByText('تخصص‌ها'));
    expect(getByText('پر کاربرد').closest('a')?.getAttribute('href')).toBe('/top');
    expect(queryByText('اتاق عمل')).toBeNull();

    fireEvent.click(getByText('بیهوشی'));
    expect(getByText('اتاق عمل').closest('a')?.getAttribute('href')).toBe('/s/or');
    expect(getByText('مشاهدهٔ همه').closest('a')?.getAttribute('href')).toBe('/s/anesthesia');
  });

  it('opens with a loading placeholder instead of nothing while the list is still empty', () => {
    const { getByText, container } = render(
      <ul>
        <SidebarNav closeSidebar={jest.fn()} menu={{ title: 'تخصص‌ها', sub_menu: [] }} />
      </ul>,
    );

    fireEvent.click(getByText('تخصص‌ها'));

    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
  });
});
