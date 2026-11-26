import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Pagination } from './Display';
import { Select } from './Dropdown';
import { FormErrorSummary, TextInput } from './Field';
import { ConfirmDialog } from './Modal';

describe('Button', () => {
  it('shows a spinner and is disabled while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('TextInput', () => {
  it('marks only invalid inputs and links the error message', () => {
    render(
      <>
        <TextInput label="Email" error="Enter a valid email address" />
        <TextInput label="Name" />
      </>,
    );
    const email = screen.getByLabelText('Email');
    const name = screen.getByLabelText('Name');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveClass('is-invalid');
    expect(email).toHaveAccessibleDescription('Enter a valid email address');
    expect(name).not.toHaveAttribute('aria-invalid');
    expect(name).not.toHaveClass('is-invalid');
  });

  it('renders a dedicated error summary', () => {
    render(<FormErrorSummary errors={['Name is required', undefined, 'Email is invalid']} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Please fix the following');
    expect(alert).toHaveTextContent('Name is required');
    expect(alert).toHaveTextContent('Email is invalid');
  });
});

function SelectHarness({ multiple = false }: { multiple?: boolean }) {
  const [single, setSingle] = useState<string | null>('b');
  const [many, setMany] = useState<string[]>([]);
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
    { value: 'c', label: 'Charlie' },
  ];
  return multiple ? (
    <>
      <Select multiple ariaLabel="Pick many" value={many} onChange={setMany} options={options} />
      <output>{many.join(',')}</output>
    </>
  ) : (
    <>
      <Select ariaLabel="Pick one" value={single} onChange={setSingle} options={options} searchable />
      <output>{single}</output>
    </>
  );
}

describe('Select (custom dropdown)', () => {
  it('opens, filters, and selects with the keyboard', async () => {
    const user = userEvent.setup();
    render(<SelectHarness />);
    const trigger = screen.getByRole('button', { name: 'Pick one' });
    expect(trigger).toHaveTextContent('Bravo');
    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('cha');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByText('c')).toBeInTheDocument();
    expect(trigger).toHaveTextContent('Charlie');
  });

  it('supports multiple selection and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<SelectHarness multiple />);
    await user.click(screen.getByRole('button', { name: 'Pick many' }));
    await user.click(screen.getByRole('option', { name: 'Alpha' }));
    await user.click(screen.getByRole('option', { name: 'Charlie' }));
    expect(screen.getByRole('option', { name: 'Alpha' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('a,c')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('shows the range and navigates pages', async () => {
    const onPage = vi.fn();
    render(<Pagination page={2} totalPages={5} total={93} limit={20} onPage={onPage} />);
    expect(screen.getByText('21–40 of 93')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPage).toHaveBeenCalledWith(3);
  });

  it('renders nothing for empty results', () => {
    const { container } = render(<Pagination page={1} totalPages={1} total={0} limit={20} onPage={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ConfirmDialog', () => {
  it('is an accessible modal that confirms destructive actions', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete project?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete project?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalled();
  });
});
