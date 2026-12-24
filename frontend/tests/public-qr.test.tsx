import type { PublicProfile } from '@qrcare/shared';
import { cleanup, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { apiError, apiOk, server } from './msw/server';
import { renderApp } from './utils/render';

const token = 'AbCdEfGhIjKlMnOpQrStUv';

const profile: PublicProfile = {
  fullName: 'Nguyễn Văn A',
  dateOfBirth: '2006-03-19',
  age: 20,
  gender: 'MALE',
  address: '12 Lê Lợi, Quận 1, TP.HCM',
  familyPhone: '+84987654321',
  bloodGroup: 'O+',
  weightKg: 60,
  heightCm: 170,
  avatarUrl: `/api/qr/${token}/avatar?v=abc123def456`,
};

describe('public QR page', () => {
  it('shows the permitted profile without requiring a login', async () => {
    let meCalls = 0;
    server.use(
      http.get(`/api/qr/${token}`, () => apiOk({ profile })),
      http.get('/api/auth/me', () => {
        meCalls += 1;
        return apiError(401, 'UNAUTHENTICATED');
      }),
    );
    const { router } = renderApp(`/qr/${token}`);

    expect(await screen.findByRole('heading', { name: 'Nguyễn Văn A' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/qr/${token}`);
    expect(screen.getByText('19/03/2006')).toBeInTheDocument();
    expect(screen.getByText('20 tuổi')).toBeInTheDocument();
    expect(screen.getByText('Nam')).toBeInTheDocument();
    expect(screen.queryByText('12 Lê Lợi, Quận 1, TP.HCM')).toBeNull();
    expect(screen.queryByText('Địa chỉ')).toBeNull();
    expect(screen.getByText('O+')).toBeInTheDocument();
    expect(screen.getByText('60 kg')).toBeInTheDocument();
    expect(screen.getByText('170 cm')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ảnh đại diện của Nguyễn Văn A' })).toHaveAttribute(
      'src',
      profile.avatarUrl,
    );
    // The family phone is tappable on a phone.
    expect(screen.getByRole('link', { name: /Gọi người nhà\s*0987 654 321/ })).toHaveAttribute(
      'href',
      'tel:+84987654321',
    );
    // A public visitor is never asked who they are.
    expect(meCalls).toBe(0);
    expect(document.title).toBe('Thông tin hỗ trợ · QR Care');
  });

  it('leaves out hidden fields but always offers the family call', async () => {
    const hidden = {
      ...profile,
      dateOfBirth: null,
      gender: null,
      address: null,
      bloodGroup: null,
      weightKg: null,
      heightCm: null,
      avatarUrl: null,
    };
    server.use(http.get(`/api/qr/${token}`, () => apiOk({ profile: hidden })));
    renderApp(`/qr/${token}`);
    expect(await screen.findByText('20 tuổi')).toBeInTheDocument();
    for (const label of ['Nhóm máu', 'Ngày sinh', 'Giới tính', 'Địa chỉ', 'Cân nặng']) {
      expect(screen.queryByText(label)).toBeNull();
    }
    cleanup();

    server.use(http.get(`/api/qr/${token}`, () => apiOk({ profile: { ...hidden, age: null } })));
    renderApp(`/qr/${token}`);
    expect(await screen.findByRole('link', { name: /Gọi người nhà/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Thông tin của mình' })).toBeNull();
  });

  it('ignores historical assignments saved in the scanner browser', async () => {
    localStorage.setItem(
      'qrc_user_conditions',
      JSON.stringify({
        [profile.familyPhone]: 'epilepsy',
        [profile.fullName]: 'asthma',
        current_user: 'trauma',
      }),
    );
    try {
      server.use(http.get(`/api/qr/${token}`, () => apiOk({ profile })));
      renderApp(`/qr/${token}`);
      await screen.findByRole('heading', { name: profile.fullName });
      expect(screen.queryByText('Bệnh lý nền / Tình trạng')).toBeNull();
    } finally {
      localStorage.removeItem('qrc_user_conditions');
    }
  });

  it('shows the condition explicitly shared by the scanned profile', async () => {
    server.use(
      http.get(`/api/qr/${token}`, () =>
        apiOk({ profile: { ...profile, publicConditionId: 'asthma' } }),
      ),
    );
    renderApp(`/qr/${token}`);
    expect(await screen.findByText('Bệnh lý nền / Tình trạng')).toBeInTheDocument();
  });

  it('offers no login, navigation or search', async () => {
    server.use(http.get(`/api/qr/${token}`, () => apiOk({ profile })));
    renderApp(`/qr/${token}`);
    await screen.findByRole('heading', { name: 'Nguyễn Văn A' });

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(/đăng nhập/i)).toBeNull();
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    // Only phone links: the family and the ambulance.
    expect(links).toEqual(['tel:+84987654321', 'tel:115']);
  });

  it('hides optional fields that are empty and shows initials without a photo', async () => {
    server.use(
      http.get(`/api/qr/${token}`, () =>
        apiOk({ profile: { ...profile, address: null, weightKg: null, avatarUrl: null } }),
      ),
    );
    renderApp(`/qr/${token}`);
    await screen.findByRole('heading', { name: 'Nguyễn Văn A' });
    expect(screen.queryByText('Địa chỉ')).toBeNull();
    expect(screen.queryByText('Cân nặng')).toBeNull();
    expect(screen.getByRole('img', { name: /chưa có ảnh đại diện/ })).toBeInTheDocument();
  });

  it('explains invalid or revoked codes and shows emergency numbers', async () => {
    server.use(http.get(`/api/qr/${token}`, () => apiError(404, 'QR_NOT_FOUND')));
    renderApp(`/qr/${token}`);
    expect(
      await screen.findByRole('heading', { name: 'Mã QR không hợp lệ hoặc đã bị thu hồi' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '115' })).toHaveAttribute('href', 'tel:115');
    expect(screen.getByRole('link', { name: '113' })).toHaveAttribute('href', 'tel:113');
  });

  it('rejects malformed tokens without calling the API', async () => {
    let calls = 0;
    server.use(
      http.get('/api/qr/:token', () => {
        calls += 1;
        return apiOk({ profile });
      }),
    );
    renderApp('/qr/not-a-token');
    expect(
      await screen.findByRole('heading', { name: 'Mã QR không hợp lệ hoặc đã bị thu hồi' }),
    ).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('lets the visitor retry after a network failure', async () => {
    let attempts = 0;
    server.use(
      http.get(`/api/qr/${token}`, () => {
        attempts += 1;
        return attempts <= 3 ? HttpResponse.error() : apiOk({ profile });
      }),
    );
    const { user } = renderApp(`/qr/${token}`);
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }, { timeout: 8000 }));
    expect(await screen.findByRole('heading', { name: 'Nguyễn Văn A' })).toBeInTheDocument();
  });

  it('switches to English and remembers the choice', async () => {
    server.use(http.get(`/api/qr/${token}`, () => apiOk({ profile })));
    const { user } = renderApp(`/qr/${token}`);
    await screen.findByRole('heading', { name: 'Nguyễn Văn A' });
    expect(screen.getByRole('button', { name: 'Tiếng Việt' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText('Hi, my name is')).toBeInTheDocument();
    expect(screen.getByText('Blood type')).toBeInTheDocument();
    expect(screen.getByText('20 years')).toBeInTheDocument();
    expect(screen.getByText('Male')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call my family/ })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Support information · QR Care');
    expect(localStorage.getItem('qrcare-public-lang')).toBe('en');

    await user.click(screen.getByRole('button', { name: 'Tiếng Việt' }));
    expect(screen.getByText('Xin chào, mình là')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('vi');
    localStorage.removeItem('qrcare-public-lang');
  });

  it('shows only emergency numbers while the owner has hidden the profile', async () => {
    server.use(http.get(`/api/qr/${token}`, () => apiOk({ paused: true, profile: null })));
    renderApp(`/qr/${token}`);
    expect(
      await screen.findByRole('heading', { name: 'Thông tin đang tạm ẩn' }),
    ).toBeInTheDocument();
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toEqual(['tel:115', 'tel:113']);
    expect(screen.queryByText('Nguyễn Văn A')).toBeNull();
  });

  it('tells the owner once that someone tried to call the family', async () => {
    const events: unknown[] = [];
    server.use(
      http.get(`/api/qr/${token}`, () => apiOk({ profile })),
      http.post(`/api/qr/${token}/events`, async ({ request }) => {
        events.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp(`/qr/${token}`);
    const call = await screen.findByRole('link', { name: /Gọi người nhà/ });
    // jsdom cannot follow tel: links; stop the navigation, keep the click handler.
    call.addEventListener('click', (e) => e.preventDefault());
    await user.click(call);
    await user.click(call);
    await vi.waitFor(() => expect(events).toEqual([{ kind: 'CALL_FAMILY' }]));
  });
});
