export type CurrentUser = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
};

export type WorkspaceOption = {
  id: string;
  name: string;
  color: string;
};

export type SidebarBoard = {
  id: string;
  name: string;
  coverPreset: string;
  coverType: "GRADIENT" | "IMAGE";
};

export type SidebarWorkspace = {
  id: string;
  name: string;
  color: string;
  boards: SidebarBoard[];
};

export type KeycloakCandidate = {
  id: string;
  username: string;
  email: string;
  name: string;
  status: "available" | "member" | "invited";
};
