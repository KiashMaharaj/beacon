import { render, screen, fireEvent } from '@testing-library/react';
import { PetPhoto } from '../pets/PetPhoto';

it('reserves the illustration while loading and recovers on a new source', () => {
  const fail = jest.fn();
  const { container, rerender } = render(
    <PetPhoto priority species="cat" alt="Clover" photoUrl="/a.jpg" onFailure={fail} />,
  );
  expect(screen.getByRole('img', { name: 'Clover' })).toBeInTheDocument();
  const first = container.querySelector('img')!;
  expect(first).toHaveAttribute('loading', 'eager');
  expect(first).toHaveAttribute('fetchpriority', 'high');
  expect(first).toHaveClass('opacity-0');
  fireEvent.error(first);
  expect(fail).toHaveBeenCalledTimes(1);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByRole('img', { name: 'Clover' })).toBeInTheDocument();
  rerender(<PetPhoto species="dog" alt="Pip" photoUrl="/b.jpg" />);
  const second = container.querySelector('img')!;
  expect(second).toHaveAttribute('loading', 'lazy');
  fireEvent.load(second);
  expect(second).not.toHaveClass('opacity-0');
});

it('makes no image request without a photo', () => {
  const { container } = render(<PetPhoto species="other" alt="Fern" />);
  expect(container.querySelector('img')).toBeNull();
});
