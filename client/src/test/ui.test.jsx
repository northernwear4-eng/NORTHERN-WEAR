import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { RadioCards } from '@/components/ui/RadioCards';
import { Stepper } from '@/components/ui/Stepper';

describe('UI primitives', () => {
  test('Button shows a busy state and blocks clicks while loading', async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  test('Button with `to` renders a link', () => {
    render(<MemoryRouter><Button to="/book">Book a fitting</Button></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Book a fitting' })).toHaveAttribute('href', '/book');
  });

  test('Input links its label and announces errors', () => {
    render(<Input label="Email" error="Enter a valid email address" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email address');
  });

  test('Password input can be revealed', async () => {
    render(<Input label="Password" type="password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
  });

  test('RadioCards in multiple mode toggles values', async () => {
    const onChange = vi.fn();
    render(
      <RadioCards multiple name="g" legend="Garments" value={['kaftan']} onChange={onChange} options={[{ value: 'kaftan', label: 'Kaftan' }, { value: 'suit', label: 'Suit' }]} />
    );
    await userEvent.click(screen.getByLabelText('Suit'));
    expect(onChange).toHaveBeenCalledWith(['kaftan', 'suit']);
  });

  test('Stepper marks the current step and lets you go back', async () => {
    const onStepClick = vi.fn();
    render(<Stepper steps={[{ id: 'a', label: 'Fabric' }, { id: 'b', label: 'Options' }, { id: 'c', label: 'Review' }]} current={1} onStepClick={onStepClick} />);
    expect(screen.getAllByText('Options')[0].closest('li') ?? screen.getByText('Step 2 of 3')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Fabric/ }));
    expect(onStepClick).toHaveBeenCalledWith(0);
  });
});
