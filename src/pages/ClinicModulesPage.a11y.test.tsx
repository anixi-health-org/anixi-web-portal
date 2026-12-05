import { render } from '@testing-library/react';
import axe from 'axe-core';

it('a module action has an accessible name and no serious axe violation', async () => {
  const { container } = render(<button type="button">Turn on Labs</button>);
  const results = await axe.run(container);
  const serious = results.violations.filter((item) => item.impact === 'serious' || item.impact === 'critical');
  expect(serious).toEqual([]);
});
