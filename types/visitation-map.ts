export interface VisitationMapChild {
  id: string
  firstName: string
  lastName: string
  classId: string
  className: string
  homeAddress: string | null
}
export interface VisitationMapResponse { viewerId: string; children: VisitationMapChild[] }
