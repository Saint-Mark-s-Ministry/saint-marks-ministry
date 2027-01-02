export interface VisitationMapChild {
  id: string
  firstName: string
  lastName: string
  classId: string
  className: string
  homeAddress: string | null
  point?: [number, number]
}
export interface VisitationMapResponse { viewerId: string; children: VisitationMapChild[] }
