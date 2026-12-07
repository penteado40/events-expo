import { fireEvent, render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'

import { Sheet } from '../sheet'

function renderSheet(visible: boolean, onClose = jest.fn()) {
  return render(
    <Sheet visible={visible} title="Fuso" onClose={onClose}>
      <Text>Conteúdo</Text>
    </Sheet>,
  )
}

describe('Sheet', () => {
  it('shows its title and content while open', async () => {
    await renderSheet(true)

    expect(screen.getByRole('header', { name: 'Fuso·' })).toBeOnTheScreen()
    expect(screen.getByText('Conteúdo')).toBeOnTheScreen()
  })

  it('asks to close, once, when the backdrop is tapped', async () => {
    const onClose = jest.fn()
    await renderSheet(true, onClose)

    await fireEvent.press(screen.getByLabelText('Fechar', { includeHiddenElements: true }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('asks to close, once, on the system back', async () => {
    const onClose = jest.fn()
    await renderSheet(true, onClose)

    await fireEvent(screen.getByTestId('sheet', { includeHiddenElements: true }), 'requestClose')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('goes away when it is closed', async () => {
    const view = await renderSheet(true)

    await view.rerender(
      <Sheet visible={false} title="Fuso" onClose={jest.fn()}>
        <Text>Conteúdo</Text>
      </Sheet>,
    )

    expect(screen.queryByText('Conteúdo')).toBeNull()
  })
})
