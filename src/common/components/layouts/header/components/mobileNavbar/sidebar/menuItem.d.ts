export interface MenuItem {
  title?: string;
  link?: string;
  newTab?: boolean;
  sub_menu?: MenuItem[];
}
