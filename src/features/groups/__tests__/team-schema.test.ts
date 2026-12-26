import { teamSchema } from '../schemas'

describe('teamSchema', () => {
  it("reads each Team's members by User id", () => {
    const json = { id: 4, name: 'Cantores', members: [{ userId: 4 }, { userId: 5 }] }

    expect(teamSchema.parse(json)).toEqual({ id: 4, name: 'Cantores', memberIds: [4, 5] })
  })
})
