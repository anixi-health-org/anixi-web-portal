import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ModuleRoute } from './ModuleRoute';

jest.mock('../../hooks/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock(
  'react-router-dom',
  () => ({
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  }),
  { virtual: true },
);

const { useAuth } = jest.requireMock('../../hooks/AuthContext') as { useAuth: jest.Mock };

it('shows the screen when the module is on', () => {
  useAuth.mockReturnValue({ practiceSession: { practice: { enabledModules: ['lab_orders'] } } });
  render(
    <ModuleRoute moduleKey="lab_orders">
      <p>Lab results</p>
    </ModuleRoute>,
  );
  expect(screen.getByText('Lab results')).toBeInTheDocument();
});

it('hides the screen when the practice has no module list', () => {
  useAuth.mockReturnValue({ practiceSession: { practice: {} } });
  render(
    <ModuleRoute moduleKey="wards">
      <p>Wards</p>
    </ModuleRoute>,
  );
  expect(screen.getByText('This module is off')).toBeInTheDocument();
  expect(screen.queryByText('Wards')).not.toBeInTheDocument();
});

it('explains the module is off and links to Modules', () => {
  useAuth.mockReturnValue({ practiceSession: { practice: { enabledModules: [] } } });
  render(
    <ModuleRoute moduleKey="lab_orders">
      <p>Lab results</p>
    </ModuleRoute>,
  );
  expect(screen.getByText('This module is off')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open Modules' })).toHaveAttribute('href', '/clinic/settings/modules');
  expect(screen.queryByText('Lab results')).not.toBeInTheDocument();
});
