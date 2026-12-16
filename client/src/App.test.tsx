import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { FLEET_STORAGE_KEY, FleetProvider } from './state/fleetStore';

const renderApp = () => render(<FleetProvider><App /></FleetProvider>);

function createBike(name: string, type: 'Road Bike' | 'Mountain Bike' = 'Road Bike') {
  fireEvent.change(screen.getByLabelText('Bicycle name'), { target: { value: name } });
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(type) }));
  fireEvent.click(screen.getByRole('button', { name: /Create bicycle|Park in garage/ }));
}

describe('onboarding & garage', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('onboards the first bike with live preview type and validation', () => {
    renderApp();
    expect(screen.getByRole('heading', { name: 'Create your first bicycle' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Garage' })).toBeNull();

    const preview = screen.getByTestId('preview-bike-type');
    fireEvent.click(screen.getByRole('radio', { name: /Mountain Bike/ }));
    expect(preview).toHaveAttribute('data-type', 'mtb');
    fireEvent.click(screen.getByRole('radio', { name: /Road Bike/ }));
    expect(preview).toHaveAttribute('data-type', 'road');

    fireEvent.click(screen.getByRole('button', { name: 'Create bicycle' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Bicycle name is required.');

    createBike('Tarmac');
    expect(JSON.parse(localStorage.getItem(FLEET_STORAGE_KEY)!).bikes[0].name).toBe('Tarmac');
    expect(screen.getByText(/1 \/ 4 bays occupied/i)).toBeInTheDocument();
    const bays = screen.getByRole('list', { name: 'Garage bays' });
    expect(within(bays).getByRole('button', { name: /BAY 01: Tarmac/ })).toBeInTheDocument();
    for (const n of ['02', '03', '04']) expect(within(bays).getByRole('button', { name: `Add bicycle to BAY ${n}` })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Enter 3D Showroom →' }).getAttribute('href')).toMatch(/^#\/bike\//);
  });

  it('fills 4 bays, disables adding, and returns to onboarding after deleting all', () => {
    renderApp();
    createBike('One');
    for (const name of ['Two', 'Three', 'Four']) {
      fireEvent.click(screen.getAllByRole('button', { name: /\+ Add Bicycle/ })[0]);
      createBike(name, 'Mountain Bike');
    }
    expect(screen.getByText(/4 \/ 4 bays occupied/i)).toBeInTheDocument();
    expect(screen.getByText('Garage full (4/4)')).toBeInTheDocument();
    for (const b of screen.getAllByRole('button', { name: /\+ Add Bicycle/ })) expect(b).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Add bicycle to BAY/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /BAY 02: Two/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete bike' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    expect(screen.getByText(/3 \/ 4 bays occupied/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add bicycle to BAY 04' })).toBeInTheDocument();

    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Delete bike' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    }
    expect(screen.getByRole('heading', { name: 'Create your first bicycle' })).toBeInTheDocument();
  });
});
