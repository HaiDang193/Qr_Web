import { act, fireEvent, render, screen } from '@testing-library/react';
import { http } from 'msw';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CprMetronome } from '../src/features/emergency/CprMetronome';
import { EmergencyLocationAction } from '../src/features/emergency/EmergencyLocationAction';
import { adminUser, dashboardReturns, signedInAs, stats } from './fixtures';
import { apiOk, server } from './msw/server';
import { renderApp } from './utils/render';

describe('CPR metronome', () => {
  afterEach(() => vi.useRealTimers());

  it('beats 110 times a minute and starts again from zero', () => {
    vi.useFakeTimers();
    render(<CprMetronome />);
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu nhịp ép tim' }));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    const beats = Number(screen.getByText(/^\d+$/).textContent);
    expect(beats).toBeGreaterThanOrEqual(109);
    expect(beats).toBeLessThanOrEqual(111);

    fireEvent.click(screen.getByRole('button', { name: 'Dừng nhịp ép tim' }));
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.queryByText(/^\d+$/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu nhịp ép tim' }));
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});

describe('first aid shortcut', () => {
  it('opens the disclaimer without asking for the GPS location first', () => {
    sessionStorage.clear();
    render(
      <MemoryRouter>
        <EmergencyLocationAction fullName="Nguyễn Văn A" familyPhone="+84987654321" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem cách sơ cứu' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Xem hướng dẫn/ }));
    // Coming back must not open a rescue dialog the visitor never opened.
    expect(sessionStorage.getItem('qrc_emergency_reopen')).toBeNull();
  });
});

describe('dashboard reminder', () => {
  it('counts customers without an active code', async () => {
    signedInAs(adminUser);
    dashboardReturns(stats);
    renderApp('/admin');
    expect(
      await screen.findByRole('link', { name: /Còn 3 khách hàng chưa có mã QR/ }),
    ).toHaveAttribute('href', '/admin/users');
  });

  it('says nothing when everyone has one', async () => {
    signedInAs(adminUser);
    server.use(
      http.get('/api/admin/dashboard', () =>
        apiOk({ stats: { ...stats, activeQrCodes: 12 }, recentCustomers: [] }),
      ),
    );
    renderApp('/admin');
    await screen.findAllByText('12');
    expect(screen.queryByText(/chưa có mã QR đang hoạt động/)).toBeNull();
  });
});
