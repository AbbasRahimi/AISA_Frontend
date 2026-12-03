import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { METAMORPHIC_RELATIONS } from '../../../models';
import MrRelationInfoButton from './MrRelationInfoButton';

describe('MrRelationInfoButton', () => {
  it.each(METAMORPHIC_RELATIONS)(
    'explains $id: relation, expected output, and thresholds',
    async (relation) => {
      render(<MrRelationInfoButton mrId={relation.id} />);

      await userEvent.click(screen.getByRole('button', {
        name: `About ${relation.id}: ${relation.name}`,
      }));

      const dialog = screen.getByRole('dialog', { name: `${relation.id} ${relation.name}` });
      expect(dialog).toHaveTextContent('Metarelation');
      expect(dialog).toHaveTextContent(relation.summary);
      expect(dialog).toHaveTextContent('Expected output');
      expect(dialog).toHaveTextContent(relation.expected);
      expect(dialog).toHaveTextContent('Thresholds');
      expect(dialog).toHaveTextContent(relation.thresholds);
    },
  );

  it('closes on Escape and when clicking the button again', async () => {
    render(<MrRelationInfoButton mrId="MR1" />);
    const button = screen.getByRole('button', { name: 'About MR1: Synonymous Replacement' });

    await userEvent.click(button);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(button);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders nothing for an unknown relation', () => {
    const { container } = render(<MrRelationInfoButton mrId="MR99" />);
    expect(container).toBeEmptyDOMElement();
  });
});
