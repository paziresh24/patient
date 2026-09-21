import { fireEvent, render } from '@testing-library/react';
import SidebarNav from './sidebarNav';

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
});
