import { fireEvent, render, screen } from '@testing-library/react-native'

import { BackButton } from '../back-button'

describe('BackButton', () => {
  it('is a "Voltar" button that goes back when pressed', async () => {
    const onPress = jest.fn()
    await render(<BackButton onPress={onPress} />)

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })
})
