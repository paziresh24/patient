export interface MenuItem {
  title?: string;
  link?: string;
  newTab?: boolean;
  highlight?: boolean;
  sub_menu?: MenuItem[];
}
