import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../Button/Button.js';
import { Toaster, toast } from './Toast.js';

const labels = { region: 'Notifications', close: 'Fermer la notification' };

type Args = {
  kind: 'default' | 'success' | 'error' | 'loading';
  onRetry: () => void;
  theme: 'dark' | 'light';
};

const show = ({ kind, onRetry }: Args) => {
  if (kind === 'success') toast.success('Liste importée', { description: '142 entrées ajoutées' });
  else if (kind === 'error')
    toast.error('Modification refusée par le serveur', {
      description: 'La valeur précédente est restaurée.',
      action: { label: 'Réessayer', onClick: onRetry },
    });
  else if (kind === 'loading') toast.loading('Synchronisation…');
  else toast('Ajouté à ma liste');
};

const meta = {
  title: 'Primitives/Toast',
  args: { kind: 'default', onRetry: fn(), theme: 'dark' },
  render: function Render(args) {
    // Shows the toast at once, so that each state is visible (and checked by axe).
    useEffect(() => {
      show(args);
      return () => {
        toast.dismiss();
      };
    }, [args]);
    return (
      <>
        <Button
          variant="secondary"
          onClick={() => {
            show(args);
          }}
        >
          Afficher
        </Button>
        <Toaster theme={args.theme} labels={labels} closeButton duration={60_000} />
      </>
    );
  },
} satisfies Meta<Args>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Success: Story = { args: { kind: 'success' } };

/** Server rejection (specs 7.3): the value is restored, with a retry action. */
export const Rejected: Story = { args: { kind: 'error' } };

export const Loading: Story = { args: { kind: 'loading' } };

export const Light: Story = {
  args: { kind: 'error', theme: 'light' },
  globals: { theme: 'light' },
};

/** Keyboard: the action button of a toast is reachable and runs with Enter. */
export const Keyboard: Story = {
  args: { kind: 'error' },
  play: async ({ args }) => {
    const region = await screen.findByRole('region', { name: /Notifications/ });
    const action = await within(region).findByRole('button', { name: 'Réessayer' });
    await expect(
      within(region).getByRole('button', { name: 'Fermer la notification' }),
    ).toBeInTheDocument();
    action.focus();
    await expect(action).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(args.onRetry).toHaveBeenCalledOnce());
  },
};
